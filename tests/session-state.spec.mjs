/**
 * Per-session enable state: the pure kernel that decides whether a given
 * agent's session (or an ancestor conversation, for subagents/rewinds) has
 * unrestricted mode on. No DSH, no fs; every branch here is a decision the
 * waterfall and the client share.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isSessionOn,
  normalizeSessionMap,
  setSessionOn,
  withoutSession,
} from '../src/session-state.js'

test('normalizeSessionMap keeps only true entries of a plain object', () => {
  assert.deepEqual(normalizeSessionMap(undefined), {})
  assert.deepEqual(normalizeSessionMap(null), {})
  assert.deepEqual(normalizeSessionMap([]), {})
  assert.deepEqual(normalizeSessionMap('x'), {})
  assert.deepEqual(normalizeSessionMap(42), {})
  assert.deepEqual(
    normalizeSessionMap({ a: true, b: false, c: 1, d: 'yes', e: true }),
    { a: true, e: true },
  )
  const input = { a: true }
  const out = normalizeSessionMap(input)
  assert.notEqual(out, input, 'returns a fresh object, never the caller object')
  out.a = false
  assert.equal(input.a, true, 'mutating the result never touches the source')
})

test('top-level session: on iff its own id is mapped', () => {
  assert.equal(isSessionOn({ s1: true }, { id: 's1' }), true)
  assert.equal(isSessionOn({}, { id: 's1' }), false)
  assert.equal(isSessionOn({ s1: true }, undefined), false)
  assert.equal(isSessionOn({ s1: true }, {}), false, 'header without id is never on')
})

test('subagent inherits its parent conversation toggle', () => {
  const headers = { s1: { id: 's1' } }
  const lookup = id => headers[id]
  const child = { id: 'c1', origin: 'subagent', parentSession: 's1' }
  assert.equal(isSessionOn({ s1: true }, child, lookup), true)
  assert.equal(isSessionOn({}, child, lookup), false)
})

test('subagent chain walks to a grandparent conversation', () => {
  const headers = { s1: { id: 's1' }, c1: { id: 'c1', origin: 'subagent', parentSession: 's1' } }
  const lookup = id => headers[id]
  const grandchild = { id: 'c2', origin: 'subagent', parentSession: 'c1' }
  assert.equal(isSessionOn({ s1: true }, grandchild, lookup), true)
  assert.equal(isSessionOn({ c2: true }, grandchild, lookup), true, 'own id also counts')
})

test('side conversation is independent; rewind inherits its source', () => {
  const headers = { s1: { id: 's1' }, src: { id: 'src' } }
  const lookup = id => headers[id]
  const side = { id: 'side1', origin: 'side', parentSession: 's1' }
  assert.equal(isSessionOn({ s1: true }, side, lookup), false, 'a side conversation keeps its own toggle')
  const rewind = { id: 'r1', origin: 'rewind', parentSession: 'src' }
  assert.equal(isSessionOn({ src: true }, rewind, lookup), true, 'a rewind child follows its source')
})

test('a parent header that cannot be resolved still matches its mapped id', () => {
  // A rewind source (or any archived ancestor) is not a live agent, so lookup
  // returns undefined. The mapped parent id must still count as an ancestor.
  const child = { id: 'c1', origin: 'subagent', parentSession: 'p1' }
  assert.equal(isSessionOn({ p1: true }, child, () => undefined), true)
  assert.equal(isSessionOn({}, child, () => undefined), false)
})

test('a broken lineage cycle terminates and stays off', () => {
  const headers = {
    a: { id: 'a', origin: 'subagent', parentSession: 'b' },
    b: { id: 'b', origin: 'subagent', parentSession: 'a' },
  }
  const lookup = id => headers[id]
  assert.equal(isSessionOn({}, headers.a, lookup), false)
})

test('setSessionOn turns a session on/off immutably', () => {
  const base = { a: true }
  const on = setSessionOn(base, 'b', true)
  assert.deepEqual(on, { a: true, b: true })
  assert.deepEqual(base, { a: true }, 'source untouched')
  const off = setSessionOn(on, 'a', false)
  assert.deepEqual(off, { b: true })
  assert.deepEqual(on, { a: true, b: true }, 'previous untouched')
  assert.equal(setSessionOn({}, '', true), undefined, 'empty id is rejected')
  assert.equal(setSessionOn({}, 42, true), undefined, 'non-string id is rejected')
})

test('withoutSession drops one id immutably', () => {
  const base = { a: true, b: true }
  assert.deepEqual(withoutSession(base, 'a'), { b: true })
  assert.deepEqual(base, { a: true, b: true })
  assert.deepEqual(withoutSession({ b: true }, 'a'), { b: true }, 'missing id is a no-op copy')
})
