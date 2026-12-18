/**
 * Per-session enable state for unrestricted mode.
 *
 * The switch is no longer one global boolean: each conversation carries its own
 * on/off. A subagent (or a rewind continuation) follows the conversation that
 * spawned it; a side conversation is independent. This module is the single
 * decision kernel — the host waterfall and the browser half both read it, and it
 * touches no DSH service, so every branch is directly testable.
 *
 * @module dsh-unrestricted/session-state
 */

/** Guard against a corrupt parent chain: a real delegation depth is tiny. */
const MAX_DEPTH = 64

/**
 * Reduce whatever the config carried into a clean `{ [sessionId]: true }` map.
 * Keeps only own-property entries whose value is exactly `true`, so a tampered
 * or legacy value (a string, a number, a prototype key) can never switch a
 * session on. Always returns a fresh object.
 * @param {unknown} raw
 * @returns {Record<string, true>}
 */
export function normalizeSessionMap(raw) {
  const out = {}
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const key of Object.keys(raw)) {
    if (key === '') continue
    if (raw[key] === true) out[key] = true
  }
  return out
}

/**
 * Whether the given agent's session has unrestricted mode on, following the
 * lineage up through subagent/rewind parents to the conversation that owns the
 * toggle. A `side` conversation is its own conversation and does not inherit.
 * @param {Record<string, true>} map - normalized enable map.
 * @param {{ id?: string, origin?: string, parentSession?: string } | undefined} header - the agent's session header.
 * @param {(id: string) => ({ id?: string, origin?: string, parentSession?: string } | undefined)} [lookupHeader] - resolves another session's header (for multi-level delegation).
 * @returns {boolean}
 */
export function isSessionOn(map, header, lookupHeader) {
  if (map === null || typeof map !== 'object' || header === null || typeof header !== 'object') return false
  if (typeof header.id !== 'string' || header.id === '') return false
  let current = header
  let depth = 0
  while (current !== undefined && depth < MAX_DEPTH) {
    if (typeof current.id === 'string' && map[current.id] === true) return true
    const origin = current.origin
    const inherits = origin === 'subagent' || origin === 'rewind'
    if (!inherits || typeof current.parentSession !== 'string' || current.parentSession === '') break
    const parentId = current.parentSession
    // The parent's own header may be gone (rewind source archived, delegation done);
    // fall back to just its id so the mapped ancestor still counts.
    current = typeof lookupHeader === 'function' ? (lookupHeader(parentId) ?? { id: parentId }) : { id: parentId }
    depth += 1
  }
  return false
}

/**
 * Return a new map with one session set on or off. Off deletes the entry, so an
 * explicit off and an absent entry behave identically and the map stays small.
 * @param {Record<string, true>} map
 * @param {string} sessionId
 * @param {boolean} on
 * @returns {Record<string, true> | undefined} undefined for an unusable id.
 */
export function setSessionOn(map, sessionId, on) {
  if (typeof sessionId !== 'string' || sessionId === '') return undefined
  const next = { ...(map ?? {}) }
  if (on) next[sessionId] = true
  else delete next[sessionId]
  return next
}

/**
 * Return a new map without one session (used when a conversation is deleted).
 * @param {Record<string, true>} map
 * @param {string} sessionId
 * @returns {Record<string, true>}
 */
export function withoutSession(map, sessionId) {
  const next = { ...(map ?? {}) }
  if (typeof sessionId === 'string' && sessionId !== '') delete next[sessionId]
  return next
}
