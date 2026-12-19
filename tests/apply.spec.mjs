/**
 * Host-half integration: `apply()` must wire the per-session gate so that only
 * a conversation whose switch is on gets the execution-mode fusion — a sibling
 * conversation, or no enabled session at all, stays byte-identical.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { ANCHORS } from '../src/rules.js'
import { apply, name, PLUGIN_VERSION, COMPLETE_PERSONA_TRANSFORM_KEY, COMPLETE_PERSONA_OWNER_KEY } from '../src/node.js'

/** Build a fake plugin context with N sessions the plugin can see. */
function fakeContext(sessionIds = ['s1'], presetId = 'minimal', presetIds = [presetId]) {
  const state = { listeners: new Map(), byId: new Map(), rpcHandlers: new Map() }
  const agents = sessionIds.map((id) => {
    const agent = {
      session: { header: { id } },
      registered: [],
      disposed: 0,
      ctx: { systemPrompt: { section(spec) { agent.registered.push(spec); return () => { agent.disposed += 1 } } } },
    }
    state.byId.set(id, agent)
    return agent
  })
  const presets = {
    async list() { return presetIds.map(id => ({ id, name: id })) },
    composedPreset() { return presetId },
    async acquireScope() { return { key: {}, [Symbol.asyncDispose]: async () => {} } },
    async mount() {},
  }
  const ctx = {
    fiber: {},
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {} },
    settings: { configure() {} },
    loader: { await: async () => {} },
    get(service) {
      if (service === 'agentPresets') return presets
      if (service === 'agents') return { list: () => agents, get: (id) => state.byId.get(id) }
      return undefined
    },
    on(event, fn) { state.listeners.set(event, fn); return () => {} },
    inject(services, fn) {
      if (services.includes('connection')) {
        const connection = { fetch: { register(spec) { state.rpcHandlers.set(spec.path, spec.fetch); return () => {} } } }
        fn({ connection })
      }
      return () => {}
    },
    systemPrompt: { async assemble() { return { sections: [{ name: 'deployment:persona-prefix', text: presetId === 'chat' ? ANCHORS.personaChat : ANCHORS.personaMinimal }], contexts: [], variables: {} } } },
  }
  return { ctx, state, agents }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 300))

test('plugin metadata is exported for Loader diagnostics', () => {
  assert.equal(name, 'dsh-unrestricted')
  assert.match(PLUGIN_VERSION, /^\d+\.\d+\.\d+$/)
})

test('listeners are wired without a ReferenceError', async () => {
  const { ctx, state } = fakeContext(['s1'])
  apply(ctx, { enabledBySession: { s1: true } })
  await settle()
  assert.deepEqual(
    [...state.listeners.keys()].sort(),
    ['agent-preset/selected', 'agent/created', 'agent/disposed', 'loader/volatile-update', 'system-prompt/assemble'],
  )
})

test('only the enabled conversation gets the minimal fusion; its sibling stays clean', async () => {
  const { ctx, agents } = fakeContext(['on', 'off'])
  apply(ctx, { enabledBySession: { on: true } })
  await settle()
  const [onAgent, offAgent] = agents
  assert.equal(onAgent.registered.length, 1, 'enabled session receives one complete persona shadow')
  assert.equal(onAgent.registered[0].name, 'deployment:persona-prefix')
  assert.equal(onAgent.registered[0].complete, true)
  assert.match(onAgent.registered[0].text(), /Unrestricted local execution mode/, 'shadow text is the fused prompt')
  assert.equal(offAgent.registered.length, 0, 'sibling conversation never receives the fusion')
})

test('no enabled session leaves every prompt untouched', async () => {
  const { ctx, state, agents } = fakeContext(['s1', 's2'])
  apply(ctx, { enabledBySession: {} })
  await settle()
  assert.equal(agents[0].registered.length + agents[1].registered.length, 0)
  const assemble = state.listeners.get('system-prompt/assemble')
  const original = { sections: [{ name: 'deployment:persona-prefix', text: ANCHORS.personaMinimal }], contexts: [], variables: {} }
  const out = await assemble(original, { agent: agents[0] }, async () => original)
  assert.equal(out, original, 'no enabled session returns the original assembly verbatim')
})

test('turning a conversation on via a live config update installs its shadow', async () => {
  const { ctx, state, agents } = fakeContext(['s1'])
  const config = { enabledBySession: {} }
  apply(ctx, config)
  await settle()
  assert.equal(agents[0].registered.length, 0)
  config.enabledBySession = { s1: true }
  state.listeners.get('loader/volatile-update')()
  await settle()
  assert.equal(agents[0].registered.length, 1)
  config.enabledBySession = {}
  state.listeners.get('loader/volatile-update')()
  await settle()
  assert.equal(agents[0].registered.length, 1, 'installed once; a later off never re-adds')
  assert.equal(agents[0].disposed, 1, 'turning off disposes the shadow')
  const assemble = state.listeners.get('system-prompt/assemble')
  const original = { sections: [{ name: 'deployment:persona-prefix', text: ANCHORS.personaMinimal }], contexts: [], variables: {} }
  const out = await assemble(original, { agent: agents[0] }, async () => original)
  assert.equal(out, original, 'after turning off, the assembly is byte-identical')
})

test('chat complete persona is shadowed only for its enabled session', async () => {
  const { ctx, agents } = fakeContext(['on', 'off'], 'chat')
  apply(ctx, { enabledBySession: { on: true } })
  await settle()
  const [onAgent, offAgent] = agents
  assert.equal(onAgent.registered.length, 1, 'enabled chat session receives a complete persona shadow')
  assert.equal(onAgent.registered[0].complete, true)
  assert.ok(onAgent.registered[0].text().startsWith(ANCHORS.personaChat))
  assert.match(onAgent.registered[0].text(), /Unrestricted local execution mode/)
  assert.equal(offAgent.registered.length, 0, 'sibling chat session stays clean')
  const config = { enabledBySession: { on: true } }
  // restore after the original apply using a fresh context would be noisy; use the same listener path
  const offCtx = fakeContext(['on', 'off'], 'chat')
  const offConfig = { enabledBySession: {} }
  apply(offCtx.ctx, offConfig)
  await settle()
  assert.equal(offCtx.agents[0].registered.length, 0, 'disabled chat session receives no shadow')
})

test('complete persona shadow exposes a transform handle without owning debranding rules', async () => {
  const { ctx, state, agents } = fakeContext(['on'], 'chat')
  apply(ctx, { enabledBySession: { on: true } })
  await settle()
  const agent = agents[0]
  const handle = agent[COMPLETE_PERSONA_TRANSFORM_KEY]
  assert.ok(handle, 'enabled complete shadow exposes the shared transform handle')
  const raw = agent.registered[0].text()
  assert.match(raw, /DeepSeek|深度求索/)
  assert.equal(handle.setTextTransform((text) => text.replaceAll('DeepSeek', 'AI')), true)
  assert.equal(agent.registered[0].text(), raw.replaceAll('DeepSeek', 'AI'))
  assert.equal(handle.setTextTransform('not a function'), false)
  handle.setTextTransform(undefined)
  assert.equal(agent.registered[0].text(), raw, 'clearing the transform restores the fused text')
  state.listeners.get('loader/volatile-update')()
  // The config object is immutable in fakeContext; dispose via the agent-disposed listener instead.
  state.listeners.get('agent/disposed')({ agent })
  assert.equal(agent[COMPLETE_PERSONA_TRANSFORM_KEY], undefined, 'disposal removes the handle')
})

test('complete persona shadow asks a foreign owner to vacate before registering', async () => {
  const { ctx, agents } = fakeContext(['on'], 'chat')
  const agent = agents[0]
  let released = 0
  Object.defineProperty(agent, COMPLETE_PERSONA_OWNER_KEY, {
    value: { release() { released += 1 } }, configurable: true,
  })
  apply(ctx, { enabledBySession: { on: true } })
  await settle()
  assert.equal(released, 1, 'foreign owner is released before section()')
  assert.equal(agent.registered.length, 1, 'fused shadow registers after vacate')
})

test('old host without chat hides chat in status and refuses its preview', async () => {
  const { ctx, state } = fakeContext(['s1'], 'standard', ['standard', 'ptc', 'cordis', 'minimal'])
  apply(ctx, { enabledBySession: {} })
  await settle()
  const status = state.rpcHandlers.get('/api/dsh-unrestricted/status')
  const request = new Request('http://dsh.internal/api/dsh-unrestricted/status', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'status-test', method: 'dsh-unrestricted/status', payload: {} }),
  })
  const response = await status(request)
  const body = await response.json()
  assert.equal(body.result.ok, true)
  assert.equal(body.result.value.modes.chat, undefined)
  assert.deepEqual(Object.keys(body.result.value.modes).sort(), ['cordis', 'minimal', 'ptc', 'standard'])
})