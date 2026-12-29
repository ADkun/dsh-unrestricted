/**
 * dsh-unrestricted host half: fuses the unrestricted execution mode into each
 * preset's ORIGINAL system prompt at assembly time and exposes read-only previews.
 *
 * Mechanism (public interfaces only):
 * - A root `system-prompt/assemble` waterfall listener receives every agent's
 *   assembly (unscoped listeners pass the dsh-scope filter). When enabled, it
 *   fuses the preset's sections structurally: extending `deployment:persona-prefix`
 *   in place, inserting the `unrestricted:execution-mode` section right after the
 *   persona, and appending boundary notes to any present `plan:policy`,
 *   `tools:ptc-only`, or `tool:structured_output` sections. Known presets keep
 *   their anchor contract; every other preset id (a user-authored preset, or one
 *   added after this build) fuses generically. Tools, contexts, and variables
 *   pass through untouched; when disabled the listener returns `next()`
 *   verbatim, so the prompt is byte-identical to the unmodified harness.
 * - The inserted section's text is the user-edited execution prompt
 *   (config.customPrompt), defaulting to the built-in block. Markdown files in
 *   prompts/ are read only as editor starting points for that field: the
 *   directory is scanned on status / recheck, never in the waterfall; tools,
 *   plans, and the rest of the prompt stay untouched.
 * - `minimal` and `chat` register their persona with `complete: true`, which the
 *   registry restores AFTER the waterfall, so waterfall edits cannot reach them.
 *   For those agents the plugin shadows `deployment:persona-prefix` at agent scope
 *   with a complete fused prompt, and disposes the shadow when the session turns
 *   off or switches to another preset.
 * - Rosterless profiles (such as `headless`, `acp`, or `sdk`) mount no
 *   `agentPresets` service; the plugin detects the active host composition
 *   (`ptc` when `tools:ptc-only` is present, otherwise `standard`) and fuses
 *   their assemblies directly.
 * - Anchor failures (startup standing-scope check or any live assembly) leave
 *   that prompt unchanged and surface the issue codes in the settings card.
 *
 * The per-session toggle and custom execution prompt live in the unrestricted
 * settings namespace (persisted to
 * $DSH_HOME/profiles/web/cordis.patch.yml). All affect the NEXT assembly of any
 * live or future agent — never an in-flight request or a logged session event.
 */
import { loadHost } from './host.js'
import { isSessionOn, normalizeSessionMap } from './session-state.js'
import {
  ANCHORS, EXECUTION_MODE_BLOCK, PRESETS, LEGACY_PRESETS, defaultCompletePersona,
  fuseSections, fusedCompletePrompt, isCompletePreset, isKnownPreset, normalizePromptText,
  renderPreview, resolveExecutionModeBlock,
} from './rules.js'
import { registerRpcRoutes } from './rpc.js'
import { builtinTemplate, defaultTemplateDir, loadTemplates } from './templates.js'

// Host packages are resolved through the running DSH entry, never through this
// bundle's own `node_modules` (a `link:` install has none). See ./host.js.
const z = loadHost('@deepseek-ai/schemastery')
const systemPromptModule = loadHost('@deepseek-ai/dsh-system-prompt')
const scopeModule = loadHost('@deepseek-ai/dsh-scope')
const toolsPipeline = loadHost('@deepseek-ai/dsh-tools/pipeline')

/**
 * Fallback renderer used only when `@deepseek-ai/dsh-system-prompt` cannot be
 * resolved: joins sections and substitutes the variables that do have values,
 * leaving the rest as literal `{{name}}`. Previews degrade; nothing else does.
 */
function fallbackRender(assembly) {
  return (assembly.sections ?? [])
    .map((section) => {
      if (section.interpolate === false) return section.text
      return String(section.text).replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (whole, name) => {
        const value = assembly.variables?.[name]
        return typeof value === 'string' ? value : whole
      })
    })
    .filter((text) => text.length > 0)
    .join('\n\n')
}

const renderPrompt = systemPromptModule?.renderPrompt ?? fallbackRender

/** Cordis plugin name used by Loader diagnostics. */
export const name = 'dsh-unrestricted'

/**
 * Cross-plugin handle for the one complete persona section registered in an agent scope.
 * dsh-unrestricted owns the fused text; other plugins (harness-identity) may transform
 * that text in place without importing host packages or registering a second section.
 */
export const COMPLETE_PERSONA_TRANSFORM_KEY = Symbol.for('adg.complete-persona.transform')

/** Marker written by a foreign complete-persona owner (harness-identity) so this plugin can ask it to vacate. */
export const COMPLETE_PERSONA_OWNER_KEY = Symbol.for('adg.complete-persona.owner')

/** Current plugin package version. */
export const PLUGIN_VERSION = '0.8.0'

/** Services required by this plugin (all base-backed profiles provide these). */
export const inject = ['settings', 'systemPrompt', 'loader']

/**
 * The volatile settings: the `enabled` flag and the selected prompt-template
 * id. Built only when schemastery resolves: without it the plugin still runs,
 * but the Settings form and live changes are absent.
 */
export const Config = typeof z?.object === 'function'
  ? z.object({
    enabled: z.boolean().default(false),
    customPrompt: z.string().default(''),
    enabledBySession: z.dict(z.boolean()).default({}),
  }).default({ enabled: false, customPrompt: '', enabledBySession: {} }).volatile()
  : undefined

/** Human-readable error text for status and RPC error branches. */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/** RpcResult success branch. */
function ok(value) {
  return { ok: true, value }
}

/**
 * Detect whether `structured_output` is exposed on an agent across DSH versions:
 * `tools.get` / `tools.getAll` on DSH >= 0.2.3, `tools.schemas` on DSH <= 0.2.2.
 * Never throws — any registry error degrades to "not present".
 * @param agent - the live agent whose tool registry to inspect.
 * @returns whether the `structured_output` tool is available.
 */
export function hasStructuredOutputTool(agent) {
  const tools = agent?.ctx?.tools
  if (tools === undefined) return false
  if (typeof tools.get === 'function') {
    try {
      if (tools.get('structured_output', agent) !== undefined) return true
    } catch (error) {
      if (error?.code === 'TOOL_REGISTRY_UNAVAILABLE') return false
    }
  }
  if (typeof tools.getAll === 'function') {
    try {
      const list = tools.getAll(agent)
      return Array.isArray(list) && list.some(tool => tool?.name === 'structured_output')
    } catch {
      return false
    }
  }
  if (typeof tools.schemas === 'function') {
    try {
      return tools.schemas(agent)?.some?.(tool => tool?.name === 'structured_output') === true
    } catch {
      return false
    }
  }
  return false
}

/**
 * Read the config value whether the host passed a schemastery handle or a plain
 * object. A handle whose `.get()` resolves to `undefined` falls back to `{}` so
 * a not-yet-initialized volatile config never yields `undefined` downstream.
 */
function readConfigValue(config) {
  if (config !== null && typeof config === 'object' && typeof config.get === 'function') {
    const current = config.get()
    return current === undefined ? {} : current
  }
  return config ?? {}
}

/**
 * @param ctx - plugin context carrying settings, systemPrompt, loader, and
 *   optional agentPresets / connection services.
 */
export function apply(ctx, config) {
  ctx.effect(() => ctx.settings.configure({ auto: false }, ctx.fiber))

  const initialConfig = readConfigValue(config)
  const initialCustomPrompt = normalizePromptText(initialConfig.customPrompt)
  const initialPromptBlock = resolveExecutionModeBlock(initialCustomPrompt)
  const state = {
    active: true,
    enabledBySession: normalizeSessionMap(initialConfig.enabledBySession),
    customPrompt: initialCustomPrompt,
    promptBlock: initialPromptBlock,
    /** Selectable templates: index 0 is always the built-in block; the rest are editor starting points. */
    templates: [builtinTemplate()],
    /** Directory scanned for markdown template files (editor starting points). */
    templateDir: defaultTemplateDir(),
    /** { file, message } rows for template files that could not be used. */
    templateProblems: [],
    /** presetId -> issue codes; a preset with an empty list is verified. */
    startup: new Map(),
    /** presetId -> in-flight startup check. */
    checking: new Map(),
    /** presetId -> issue codes observed on live assemblies. */
    runtime: new Map(),
    /** Agent -> { presetId, dispose } for complete-persona shadows. */
    shadows: new Map(),
    /** Agent -> original complete persona text captured from a read-only probe. */
    completeBasePersona: new WeakMap(),
    /** Agent -> optional transform applied to the fused complete persona text. */
    completeTransforms: new WeakMap(),
    /** Agents whose persona was registered by the caller, not the host preset. */
    customComplete: new WeakSet(),
    /** Agents currently being probed for complete-section ownership. */
    probingComplete: new WeakSet(),
    /** Agents already disposed, guarding async shadow probes against late writes. */
    disposed: new WeakSet(),
    /** presetId -> last successfully fused top-level live assembly (the deploy preview). */
    fusedText: new Map(),
  }

  /** All known issues for one preset (startup check + live observations). */
  function modeIssues(presetId) {
    return [...state.startup.get(presetId) ?? [], ...state.runtime.get(presetId) ?? []]
  }

  /** Execution-mode section text to fuse into the next assembly. */
  function activeBlock() {
    return state.promptBlock
  }

  /** Resolve another session's header by id (multi-level delegation chain). */
  function headerOf(sessionId) {
    try {
      return ctx.get('agents')?.get?.(sessionId)?.session?.header
    } catch {
      return undefined
    }
  }

  /** Whether this agent's conversation has unrestricted mode on. */
  function sessionOn(agent) {
    return isSessionOn(state.enabledBySession, agent?.session?.header, headerOf)
  }

  /** Whether the user's custom prompt overrides the built-in block. */
  function isCustomPromptActive() {
    return state.customPrompt.trim() !== '' && state.promptBlock !== EXECUTION_MODE_BLOCK
  }

  let templateLoad

  /**
   * Read the template directory on the host half only — started once at apply,
   * then status, preview, recheck. The assembly waterfall never begins a scan;
   * it only awaits one already in flight and receives `activeBlock()` text.
   * @param {boolean} [force] - rescan even when a scan already ran.
   */
  function ensureTemplates(force = false) {
    if (!force && templateLoad !== undefined) return templateLoad
    templateLoad = loadTemplates(defaultTemplateDir()).then((loaded) => {
      state.templateDir = loaded.dir
      state.templates = loaded.templates
      state.templateProblems = loaded.problems
      refreshFusion()
    }).catch((error) => {
      state.templateProblems = [{ file: state.templateDir, message: messageOf(error) }]
    })
    return templateLoad
  }

  /** Drop cached previews after rule text or preset state changes. */
  function refreshFusion() {
    state.fusedText.clear()
  }

  /**
   * Capture a read-only ToolStep for standing-scope previews on DSH >= 0.2.3 so
   * PTC presets render their `tools:ptc-only` / `tools:sdk` sections during
   * preview. Returns `undefined` on older hosts, when no root tool registry is
   * active, or when `@deepseek-ai/dsh-tools/pipeline` cannot be resolved — preview
   * then degrades to the previous assembly; nothing else changes.
   * @param scope - the scope key to capture tools for, or `undefined` for global.
   */
  function capturePreviewToolStep(scope) {
    const tools = ctx.get('tools')
    if (tools === undefined || typeof tools.getAll !== 'function') return undefined
    const ToolStep = toolsPipeline?.ToolStep
    if (typeof ToolStep?.capture !== 'function') return undefined
    try {
      return ToolStep.capture(tools, scope)
    } catch {
      return undefined
    }
  }

  /**
   * Read the standing assembly of a preset using the registry's scope lease
   * (DSH >= 0.2.1) or a temporary mounted scope fallback. In rosterless
   * profiles, assemble the global host layer directly.
   */
  async function presetAssembly(presetId) {
    // 预设声明与本插件是并列 Loader 条目；服务可用时，声明仍可能尚未注册。
    await ctx.loader.await()
    const presets = ctx.get('agentPresets')
    if (presets === undefined) {
      const toolStep = capturePreviewToolStep(undefined)
      return await ctx.systemPrompt.assemble(toolStep === undefined ? {} : { toolStep })
    }
    if (typeof presets.acquireScope === 'function') {
      const lease = await presets.acquireScope(presetId)
      try {
        const toolStep = capturePreviewToolStep(lease.key)
        return await ctx.systemPrompt.assemble(toolStep === undefined ? { scope: lease.key } : { scope: lease.key, toolStep })
      } finally {
        await lease[Symbol.asyncDispose]()
      }
    }
    const createScope = scopeModule?.createScope
    if (typeof createScope !== 'function') {
      // No scope primitive available: probe the standing global assembly.
      const toolStep = capturePreviewToolStep(undefined)
      return await ctx.systemPrompt.assemble(toolStep === undefined ? {} : { toolStep })
    }
    const key = {}
    const scope = createScope(ctx, key)
    try {
      await presets.mount(scope.ctx, presetId)
      const toolStep = capturePreviewToolStep(key)
      return await ctx.systemPrompt.assemble(toolStep === undefined ? { scope: key } : { scope: key, toolStep })
    } finally {
      await scope.dispose()
    }
  }

  /**
   * Enumerate the presets this profile can run. A live roster wins when available
   * (so old hosts hide `chat`, and user-authored presets appear); the built-in ids
   * are the fallback for rosterless profiles or a failed registry read.
   */
  async function presetRoster() {
    const presets = ctx.get('agentPresets')
    if (presets !== undefined && typeof presets.list === 'function') {
      try {
        await ctx.loader.await()
        const listed = await presets.list()
        if (Array.isArray(listed) && listed.length > 0) {
          const byId = new Map()
          for (const preset of listed) {
            if (typeof preset?.id !== 'string' || preset.id === '') continue
            byId.set(preset.id, {
              id: preset.id,
              name: preset.name ?? preset.description,
              known: isKnownPreset(preset.id),
              broken: preset.broken,
            })
          }
          const ordered = []
          for (const id of PRESETS) {
            const row = byId.get(id)
            if (row !== undefined) { ordered.push(row); byId.delete(id) }
          }
          ordered.push(...[...byId.values()].sort((a, b) => a.id.localeCompare(b.id)))
          if (ordered.length > 0) return ordered
        }
      } catch {
        // A roster read is a convenience; the built-in fallback still fuses.
      }
    }
    return LEGACY_PRESETS.map(id => ({ id, name: undefined, known: true }))
  }

  /** All preset ids currently in the roster (shipped ids always included). */
  async function presetIds() {
    return (await presetRoster()).map(row => row.id)
  }

  /**
   * Run the standing-scope anchor check for ONE preset (lazy per-preset, so a
   * minimal toggle never waits on the other three mounts). Idempotent per
   * preset until `recheck` clears it.
   */
  function ensureCheck(presetId) {
    let pending = state.checking.get(presetId)
    if (pending !== undefined) return pending
    pending = (async () => {
      const issues = []
      try {
        await ensureTemplates()
        await ctx.loader.await()
        const presets = ctx.get('agentPresets')
        if (presets === undefined) {
          // Rosterless profile (e.g. headless / sdk): live assembly checks the
          // host sections directly.
          state.startup.set(presetId, issues)
          return
        }
        const assembly = await presetAssembly(presetId)
        const fused = fuseSections(assembly.sections, presetId, { block: activeBlock() })
        if (fused.issues !== undefined) issues.push(...fused.issues)
      } catch (error) {
        issues.push(`preset probe failed: ${messageOf(error)}`)
      }
      state.startup.set(presetId, issues)
    })().catch((error) => {
      state.startup.set(presetId, [`preset probe failed: ${messageOf(error)}`])
    })
    state.checking.set(presetId, pending)
    return pending
  }

  /** Check every preset in the roster once (status surface and `recheck`). */
  async function ensureChecks() {
    await Promise.all((await presetIds()).map(presetId => ensureCheck(presetId)))
  }

  /** Remove a complete-persona shadow when its session switches off or away. */
  function unshadowComplete(agent) {
    const entry = state.shadows.get(agent)
    if (entry === undefined) return
    state.shadows.delete(agent)
    removeCompleteHandle(agent)
    entry.dispose()
  }

  /** Expose the transform hook only while this plugin owns the agent's complete shadow. */
  function installCompleteHandle(agent) {
    if (agent === undefined) return
    const handle = {
      setTextTransform(transform) {
        if (transform !== undefined && typeof transform !== 'function') return false
        if (transform === undefined) state.completeTransforms.delete(agent)
        else state.completeTransforms.set(agent, transform)
        return true
      },
    }
    try {
      Object.defineProperty(agent, COMPLETE_PERSONA_TRANSFORM_KEY, {
        value: handle, configurable: true, enumerable: false, writable: false,
      })
    } catch {
      // Frozen agent: skip the contract; the fused shadow still works.
    }
  }

  /** Remove the transform hook when the shadow is disposed or ownership changes. */
  function removeCompleteHandle(agent) {
    if (agent === undefined) return
    state.completeTransforms.delete(agent)
    try { delete agent[COMPLETE_PERSONA_TRANSFORM_KEY] } catch { /* already gone */ }
  }

  /** Resolve the composed preset id for a live agent, or infer `ptc`/`standard`
   * when running in a rosterless profile (e.g. headless / sdk).
   */
  function resolveAgentPreset(agent, sections) {
    const presets = ctx.get('agentPresets')
    if (presets !== undefined) {
      try {
        return presets.composedPreset(agent.ctx)
      } catch {
        return undefined // scope chain not readable; leave the agent untouched
      }
    }
    if (sections !== undefined) {
      return sections.some(section => section.name === 'tools:ptc-only' && section.text.trim() !== '')
        ? 'ptc'
        : 'standard'
    }
    return undefined
  }

  /** Resolve the original persona text captured for this agent, or its built-in anchor. */
  function resolveBaseCompletePersona(agent, presetId) {
    const cached = agent !== undefined ? state.completeBasePersona.get(agent) : undefined
    if (typeof cached === 'string' && cached.trim() !== '') return cached
    return defaultCompletePersona(presetId)
  }

  /** Detect a host-owned complete persona rather than a caller-supplied child persona. */
  function isCompletePresetAssembly(sections) {
    const persona = sections.find(section => section.name === 'deployment:persona-prefix')
    if (persona === undefined) return false
    if (typeof persona.order === 'number') return persona.complete === true
    return sections.length === 1
  }

  /** Install the fused complete persona in the agent scope, asking a foreign owner to vacate first. */
  async function installCompleteShadow(agent, presetId) {
    if (!state.active || !sessionOn(agent) || state.disposed.has(agent)) return
    if (!isCompletePreset(presetId) || resolveAgentPreset(agent) !== presetId) return
    if (state.shadows.has(agent) || state.customComplete.has(agent)) return
    const foreignOwner = agent?.[COMPLETE_PERSONA_OWNER_KEY]
    if (typeof foreignOwner?.release === 'function') {
      try { await foreignOwner.release() } catch { /* owner already gone; continue with host checks */ }
    }
    if (!state.active || !sessionOn(agent) || state.disposed.has(agent)) return
    if (state.shadows.has(agent) || state.customComplete.has(agent)) return
    const basePersona = resolveBaseCompletePersona(agent, presetId)
    let dispose
    try {
      dispose = agent.ctx.systemPrompt.section({
        name: 'deployment:persona-prefix',
        order: 0,
        complete: true,
        interpolate: false,
        text: (context) => {
          const fused = hasStructuredOutputTool(context?.agent)
            ? fusedCompletePrompt(basePersona, ANCHORS.structuredOutputFull, activeBlock())
            : fusedCompletePrompt(basePersona, '', activeBlock())
          const transform = state.completeTransforms.get(agent)
          if (typeof transform !== 'function') return fused
          try {
            const transformed = transform(fused)
            return typeof transformed === 'string' ? transformed : fused
          } catch {
            return fused
          }
        },
      })
    } catch (error) {
      if (messageOf(error) !== 'prompt section "deployment:persona-prefix" is already registered in this scope') throw error
      state.customComplete.add(agent)
      removeCompleteHandle(agent)
      return
    }
    installCompleteHandle(agent)
    state.shadows.set(agent, { presetId, dispose })
  }

  /** Probe once, then keep an agent's complete-persona shadow aligned with its preset. */
  function syncCompleteShadow(agent) {
    if (!state.active || !sessionOn(agent) || state.disposed.has(agent)) {
      unshadowComplete(agent)
      return
    }
    const presetId = resolveAgentPreset(agent)
    if (!isCompletePreset(presetId)) {
      unshadowComplete(agent)
      return
    }
    const existing = state.shadows.get(agent)
    if (existing !== undefined) {
      if (existing.presetId !== presetId) {
        unshadowComplete(agent)
        state.completeBasePersona.delete(agent)
      } else return
    }
    if (state.customComplete.has(agent) || state.probingComplete.has(agent)) return
    state.probingComplete.add(agent)
    // 先挂句柄再异步探测：即使 harness-identity 的 listener 先注册，它也能看到所有权并让出 shadow。
    installCompleteHandle(agent)
    void ctx.systemPrompt.assemble({ scope: agent }).then(async (assembly) => {
      if (!state.active || !sessionOn(agent) || state.disposed.has(agent)) {
        removeCompleteHandle(agent)
        return
      }
      if (resolveAgentPreset(agent) !== presetId) {
        removeCompleteHandle(agent)
        return
      }
      if (isCompletePresetAssembly(assembly.sections)) {
        const persona = assembly.sections.find(section => section.name === 'deployment:persona-prefix')
        if (typeof persona?.text === 'string' && persona.text.trim() !== '') {
          state.completeBasePersona.set(agent, persona.text)
        }
        installCompleteShadow(agent, presetId)
      } else {
        state.customComplete.add(agent)
        removeCompleteHandle(agent)
      }
    }).catch(() => {
      // Agent or scope disposed while probing; ignore transient error.
      removeCompleteHandle(agent)
    }).finally(() => {
      state.probingComplete.delete(agent)
    })
  }

  /** Drop every persona shadow (toggle off or plugin disposal). */
  function clearShadows() {
    for (const [agent, entry] of state.shadows) {
      removeCompleteHandle(agent)
      entry.dispose()
    }
    state.shadows.clear()
  }

  /**
   * Re-evaluate every live agent against the current per-session map: turn the
   * complete-persona shadow on for sessions now on
   */
  function reconcileAgents() {
    const agents = ctx.get('agents')
    if (agents === undefined) return
    for (const agent of agents.list()) {
      if (sessionOn(agent)) syncCompleteShadow(agent)
      else unshadowComplete(agent)
    }
  }

  /** Drop per-preset live diagnostics and cached previews (on content changes). */
  function resetRuntime() {
    state.runtime.clear()
    state.fusedText.clear()
  }

  /** Current card view: toggle, version, and per-preset state (roster-driven). */
  async function statusPayload() {
    const modes = {}
    for (const row of await presetRoster()) {
      const issues = modeIssues(row.id)
      modes[row.id] = {
        state: !state.startup.has(row.id)
          ? 'checking'
          : issues.length > 0 ? 'failed' : 'active',
        issues,
        name: row.name,
        known: row.known,
        broken: row.broken,
      }
    }
    return {
      enabled: Object.keys(state.enabledBySession).length > 0,
      enabledBySession: { ...state.enabledBySession },
      enabledSessionCount: Object.keys(state.enabledBySession).length,
      customPrompt: state.customPrompt,
      defaultPrompt: EXECUTION_MODE_BLOCK,
      isCustomPrompt: isCustomPromptActive(),
      version: PLUGIN_VERSION,
      /** Directory scanned for editor-starting-point templates. */
      templateDir: state.templateDir,
      templates: state.templates.map(entry => ({
        id: entry.id,
        builtin: entry.builtin,
        title: entry.title,
        text: entry.text,
        bytes: entry.bytes,
        lines: entry.lines,
      })),
      templateProblems: state.templateProblems,
      modes,
    }
  }

  /** One line-count/byte summary so the preview reports size metadata. */
  function summarize(text) {
    return {
      text,
      bytes: Buffer.byteLength(text, 'utf8'),
      lines: text.split('\n').length,
    }
  }

  /**
   * Variables to bind in a standing-scope preview. When a live agent exists,
   * borrow its route and working directory so the card reads a realistic
   * prompt instead of raw slots.
   */
  function previewVariables() {
    const variables = {}
    try {
      const agents = ctx.get('agents')
      const agent = agents?.list?.()[0]
      if (agent !== undefined) {
        variables.provider = agent.options.provider
        variables.model = agent.options.model
        variables.cwd = agent.session.header.cwd
      }
    } catch {
      // No agent service or an unreadable session: literal slots are fine.
    }
    return variables
  }

  /**
   * Build the deploy preview for ONE preset from the same assembly path the
   * live fusion uses. Read-only — never mutates prompt state.
   */
  async function previewFor(presetId) {
    if (typeof presetId !== 'string' || presetId === '') {
      return { presetId, available: false, errorCode: 'unsupported-preset', reason: 'missing preset id' }
    }
    const roster = await presetRoster()
    if (!roster.some(row => row.id === presetId)) {
      return { presetId, available: false, errorCode: 'unsupported-preset', reason: 'preset not registered by this host' }
    }
    const cached = state.fusedText.get(presetId)
    if (cached !== undefined) {
      return { presetId, available: true, source: 'live', ...summarize(cached) }
    }
    try {
      await ensureTemplates()
      const assembly = await presetAssembly(presetId)
      let fused
      if (isCompletePreset(presetId)) {
        const rawPersona = assembly.sections.find(section => section.name === 'deployment:persona-prefix')?.text
        const basePersona = typeof rawPersona === 'string' && rawPersona.trim() !== ''
          ? rawPersona
          : defaultCompletePersona(presetId)
        fused = {
          sections: [{
            name: 'deployment:persona-prefix',
            order: 0,
            interpolate: false,
            text: fusedCompletePrompt(basePersona, '', activeBlock()),
          }],
        }
      } else {
        fused = fuseSections(assembly.sections, presetId, { block: activeBlock() })
      }
      if (fused.issues !== undefined) {
        return {
          presetId,
          available: false,
          errorCode: fused.issues.includes('missing-persona') ? 'missing-persona' : 'preview-failed',
          reason: fused.issues.join('; '),
        }
      }
      const previewAssembly = { ...assembly, sections: fused.sections }
      const variables = { ...previewAssembly.variables, ...previewVariables() }
      const text = renderPreview({ ...previewAssembly, variables }, renderPrompt)
      return { presetId, available: true, source: 'standing', ...summarize(text) }
    } catch (error) {
      return {
        presetId,
        available: false,
        errorCode: 'preview-failed',
        reason: messageOf(error),
      }
    }
  }

  /** RPC endpoint handler for the settings card. */
  async function handleRpc(endpoint, payload) {
    switch (endpoint) {
      case 'status': {
        await ensureTemplates()
        await ensureChecks()
        return ok(await statusPayload())
      }
      case 'preview': {
        // Private channels forward the client payload verbatim; accept the
        // `{ args }` envelope too so this handler survives a caller that
        // follows the gateway convention.
        const presetId = payload?.presetId ?? payload?.args?.presetId
        return ok(await previewFor(presetId))
      }
      case 'recheck': {
        state.checking.clear()
        state.startup.clear()
        state.runtime.clear()
        state.fusedText.clear()
        await ensureTemplates(true)
        await ensureChecks()
        reconcileAgents()
        return ok(await statusPayload())
      }
      default:
        return {
          ok: false,
          error: {
            code: 'internal',
            message: `dsh-unrestricted: unknown endpoint ${JSON.stringify(endpoint)}`,
            details: {},
          },
        }
    }
  }

  ctx.on('system-prompt/assemble', async (assembly, context, next) => {
    const original = await next()
    const agent = context.agent
    if (agent === undefined) return original
    // Only this conversation's switch decides fusion; a sibling being on never leaks here.
    const enabled = sessionOn(agent)
    if (!enabled && !state.shadows.has(agent)) return original
    const presetId = resolveAgentPreset(agent, original.sections)
    if (presetId === undefined) {
      unshadowComplete(agent)
      return original
    }

    let current = original

    if (isCompletePreset(presetId)) {
      const persona = current.sections.find(section => section.name === 'deployment:persona-prefix')
      const existingShadow = state.shadows.get(agent)
      if (existingShadow !== undefined && existingShadow.presetId !== presetId) {
        unshadowComplete(agent)
        state.completeBasePersona.delete(agent)
      }
      if (!state.shadows.has(agent) && !state.customComplete.has(agent)) {
        if (isCompletePresetAssembly(current.sections)) {
          if (typeof persona?.text === 'string' && persona.text.trim() !== '') {
            state.completeBasePersona.set(agent, persona.text)
          }
          if (enabled) installCompleteShadow(agent, presetId)
        } else state.customComplete.add(agent)
      }
      if (state.customComplete.has(agent) && enabled) {
        const fused = fuseSections(current.sections, presetId, {
          isSubagent: true,
          block: activeBlock(),
        })
        if (fused.issues !== undefined) {
          state.runtime.set(presetId, fused.issues)
          return current
        }
        state.runtime.delete(presetId)
        current = { ...current, sections: fused.sections }
      } else if (state.shadows.has(agent)) {
        state.fusedText.set(presetId, fusedCompletePrompt(resolveBaseCompletePersona(agent, presetId), '', activeBlock()))
      }
      return current
    }

    if (state.shadows.has(agent)) unshadowComplete(agent)

    if (enabled) {
      const isSubagent = current.contexts.some(entry => entry.name === 'subagent:delegation')
      const fused = fuseSections(current.sections, presetId, {
        isSubagent,
        block: activeBlock(),
      })
      if (fused.issues !== undefined) {
        state.runtime.set(presetId, fused.issues)
        return current
      }
      state.runtime.delete(presetId)
      current = { ...current, sections: fused.sections }
      if (!isSubagent) {
        try {
          state.fusedText.set(presetId, renderPreview({ ...original, sections: fused.sections }, renderPrompt))
        } catch {
          state.fusedText.delete(presetId)
        }
      }
    }

    return current
  })

  ctx.on('agent/created', ({ agent }) => {
    if (!sessionOn(agent)) return
    syncCompleteShadow(agent)
  }, { global: true })

  ctx.on('agent-preset/selected', (sessionId) => {
    const agent = ctx.get('agents')?.get?.(sessionId)
    if (agent === undefined) return
    state.customComplete.delete(agent)
    state.completeBasePersona.delete(agent)
    unshadowComplete(agent)
    if (!sessionOn(agent)) return
    syncCompleteShadow(agent)
  }, { global: true })

  ctx.on('agent/disposed', ({ agent }) => {
    state.disposed.add(agent)
    state.customComplete.delete(agent)
    state.completeBasePersona.delete(agent)
    unshadowComplete(agent)
    removeCompleteHandle(agent)
  }, { global: true })

  ctx.effect(() => {
    const unwatch = ctx.on('loader/volatile-update', () => {
      const nextConfig = readConfigValue(config)
      const nextCustomPrompt = normalizePromptText(nextConfig.customPrompt)
      const promptChanged = nextCustomPrompt !== state.customPrompt
      state.customPrompt = nextCustomPrompt
      state.promptBlock = resolveExecutionModeBlock(nextCustomPrompt)
      state.enabledBySession = normalizeSessionMap(nextConfig.enabledBySession)
      if (promptChanged) refreshFusion()
      else resetRuntime()
      reconcileAgents()
    })
    // Re-evaluate agents that predate this apply (plugin reload or session resume).
    reconcileAgents()
    return () => {
      state.active = false
      state.enabledBySession = {}
      unwatch()
      clearShadows()
    }
  }, 'dsh-unrestricted: per-session lifecycle')

  // Web/Desktop 状态通道由官方 Connection 认证；headless 组合无需提供 connection 服务。
  ctx.inject(['connection'], (connectionCtx) => registerRpcRoutes(connectionCtx.connection, handleRpc))
}
