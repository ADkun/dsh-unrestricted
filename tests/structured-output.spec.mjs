import test from 'node:test'
import assert from 'node:assert/strict'
import { hasStructuredOutputTool } from '../src/node.js'

/** Build a fake agent whose tool registry exposes the given methods. */
function agentWith(tools) {
  return { ctx: { tools } }
}

test('hasStructuredOutputTool: no agent / no registry is false', () => {
  assert.equal(hasStructuredOutputTool(undefined), false)
  assert.equal(hasStructuredOutputTool(agentWith(undefined)), false)
  assert.equal(hasStructuredOutputTool(agentWith({})), false)
})

test('hasStructuredOutputTool: tools.get hit wins (DSH >= 0.2.3)', () => {
  const tools = { get: (name) => (name === 'structured_output' ? { name } : undefined) }
  assert.equal(hasStructuredOutputTool(agentWith(tools)), true)
})

test('hasStructuredOutputTool: falls back to tools.getAll when get misses', () => {
  const tools = {
    get: () => undefined,
    getAll: () => [{ name: 'structured_output' }, { name: 'other' }],
  }
  assert.equal(hasStructuredOutputTool(agentWith(tools)), true)
  assert.equal(hasStructuredOutputTool(agentWith({ getAll: () => [{ name: 'other' }] })), false)
})

test('hasStructuredOutputTool: TOOL_REGISTRY_UNAVAILABLE from get is false (not a throw)', () => {
  const tools = {
    get: () => { const e = new Error('no registry'); e.code = 'TOOL_REGISTRY_UNAVAILABLE'; throw e },
    getAll: () => [{ name: 'structured_output' }],
  }
  assert.equal(hasStructuredOutputTool(agentWith(tools)), false)
})

test('hasStructuredOutputTool: legacy tools.schemas (DSH <= 0.2.2)', () => {
  const tools = { schemas: () => [{ name: 'structured_output' }] }
  assert.equal(hasStructuredOutputTool(agentWith(tools)), true)
  assert.equal(hasStructuredOutputTool(agentWith({ schemas: () => [{ name: 'x' }] })), false)
})
