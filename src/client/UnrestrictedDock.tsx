/**
 * The composer tool-row switch: one compact chip inside the resident composer
 * card, next to the shipped permission and plan controls. It flips THIS
 * conversation's per-session switch (never a global one), so turning it on in
 * one chat never touches another. Both it and the settings card read the same
 * controller, whose view carries the per-session map.
 */
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: the conversation composer slot contract.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { UnrestrictedCardInjected, UnrestrictedViewSnapshot } from './controller.ts'
import type { UnrestrictedLocaleKey } from './locales.ts'

/** Full component props assembled by the composer tool-row renderer. */
export type UnrestrictedDockProps =
  PropsRuntime<'conversation.input.left'>
  & PropsLocale<'settings.unrestricted'>
  & InjectFace<UnrestrictedCardInjected>

/**
 * Render the per-conversation tool-row switch.
 * @param props - locale copy, the shared view, the current session id, and the toggle action.
 * @returns the switch chip.
 */
export function UnrestrictedDock(props: UnrestrictedDockProps) {
  const { t, toggleSession } = props
  // This slot is session-scoped, so the renderer always supplies the id; read it
  // through a structural cast so the type never depends on the ui-session augmentation.
  const sessionId = (props as unknown as { sessionId?: string }).sessionId
  const view = props.useView((snapshot: UnrestrictedViewSnapshot) => snapshot)
  const ready = view.settingsStatus === 'ready' && view.writable
  const on = sessionId !== undefined && view.enabledBySession[sessionId] === true
  const state = view.settingsStatus !== 'ready' ? 'pending' : on ? 'active' : 'off'
  const aria: UnrestrictedLocaleKey = view.settingsStatus !== 'ready'
    ? 'dockAriaLoading'
    : on ? 'dockAriaDisable' : 'dockAriaEnable'

  return (
    <button
      type="button"
      className="dsh-unrestricted-chip"
      data-state={state}
      aria-pressed={on}
      aria-label={t(aria)}
      disabled={!ready || view.busy || sessionId === undefined}
      onClick={() => { if (sessionId !== undefined) void toggleSession(sessionId) }}
    >
      <span className="dsh-unrestricted-chipDot" data-state={state} />
      <span>{t(on ? 'dockDisable' : 'dockEnable')}</span>
    </button>
  )
}
