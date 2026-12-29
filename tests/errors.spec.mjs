/** Localized banner copy for the host's HTTP 403 fence and transport errors. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { localizeBannerError } from '../src/client/errors.ts'
import { en, zh } from '../src/client/locales.ts'

test('403 transport failure explains the host access fence instead of raw HTTP text', () => {
  const error = 'transport failure for /api/dsh-unrestricted/status: HTTP 403'
  assert.equal(localizeBannerError(error, k => zh[k]), zh.errorRpcForbidden)
  assert.equal(localizeBannerError(error, k => en[k]), en.errorRpcForbidden)
})

test('disconnect and generic errors keep their existing copy', () => {
  assert.equal(localizeBannerError('network disconnected', k => zh[k]), zh.errorRpcDisconnected)
  assert.equal(localizeBannerError('handler failure: boom', k => zh[k]), zh.operationFailed + 'handler failure: boom')
})
