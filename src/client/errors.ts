/** Copy decisions for top-level RPC and settings errors. */
import type { UnrestrictedLocaleKey } from './locales.ts'

/** Friendly localized text for top-level RPC or settings errors. */
export function localizeBannerError(
  message: string,
  t: (key: UnrestrictedLocaleKey) => string,
): string {
  const lower = message.toLowerCase()
  if (lower.includes('http 403')) return t('errorRpcForbidden')
  if (lower.includes('disconnect') || lower.includes('closed') || lower.includes('network') || lower.includes('timeout')) {
    return t('errorRpcDisconnected')
  }
  return `${t('operationFailed')}${message}`
}
