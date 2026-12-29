/** DSH 0.4.1 mode terminology and the fork's locale contract. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { en, zh } from '../src/client/locales.ts'

test('zh/en dictionaries share keys and keep fork-only per-session copy', () => {
  assert.deepEqual(Object.keys(en), Object.keys(zh))
  assert.equal(Object.keys(zh).length, 78)
  assert.ok(zh.sessionScopeNote.includes('按会话'))
  assert.ok(en.sessionScopeNote.includes('per conversation'))
  assert.equal(zh.dockEnable, '破 关')
  assert.equal(en.dockEnable, 'Unrestricted off')
  assert.ok(zh.errorRpcForbidden.includes('403'))
  assert.ok(en.errorRpcForbidden.includes('403'))
})

test('mode labels follow DSH 0.4.1 terminology', () => {
  assert.equal(zh.modePtc, '智能体模式')
  assert.equal(zh.modeChat, '聊天模式')
  assert.equal(zh.modeStandard, '传统模式')
  assert.equal(zh.modeMinimal, '极简模式')
  assert.equal(en.modePtc, 'Agent Mode')
  assert.equal(en.modeChat, 'Chat Mode')
  assert.equal(en.modeStandard, 'Legacy Mode')
  assert.equal(en.modeMinimal, 'Minimal Mode')
  assert.equal(zh.presetPtc, 'ptc')
  assert.equal(en.presetStandard, 'standard')
})

test('locale/ja.json is neutral metadata and the UI registers zh/en only', async () => {
  const ja = JSON.parse(await readFile(new URL('../locale/ja.json', import.meta.url), 'utf8'))
  assert.deepEqual(Object.keys(ja), ['meta'])
  assert.equal(typeof ja.meta.title, 'string')
  assert.equal(typeof ja.meta.description, 'string')
  const entry = await readFile(new URL('../src/client/index.tsx', import.meta.url), 'utf8')
  assert.ok(entry.includes('{ zh, en }'))
  assert.equal(entry.includes('ja'), false)
})
