/** Тонкая типизированная обёртка над Telegram WebApp API. */

export type ColorScheme = 'light' | 'dark'

type InvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending'

export interface TgUser {
  id: number
  first_name?: string
  last_name?: string
  username?: string
  language_code?: string
  is_premium?: boolean
  photo_url?: string
}

interface HapticFeedback {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void
  notificationOccurred(type: 'error' | 'success' | 'warning'): void
  selectionChanged(): void
}

interface BackButton {
  isVisible: boolean
  show(): void
  hide(): void
  onClick(cb: () => void): void
  offClick(cb: () => void): void
}

export interface WebApp {
  initData: string
  initDataUnsafe: { user?: TgUser; auth_date?: number; hash?: string }
  version: string
  platform: string
  colorScheme: ColorScheme
  themeParams: Record<string, string>
  isExpanded: boolean
  viewportStableHeight: number
  HapticFeedback: HapticFeedback
  BackButton: BackButton
  ready(): void
  expand(): void
  close(): void
  onEvent(event: string, cb: (...args: unknown[]) => void): void
  offEvent(event: string, cb: (...args: unknown[]) => void): void
  openLink(url: string, options?: { try_instant_view?: boolean }): void
  openTelegramLink(url: string): void
  openInvoice(url: string, cb?: (status: InvoiceStatus) => void): void
  setHeaderColor(color: string): void
  setBackgroundColor(color: string): void
  disableVerticalSwipes?(): void
  enableClosingConfirmation?(): void
}

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp }
  }
}

export const tg: WebApp | undefined =
  typeof window === 'undefined' ? undefined : window.Telegram?.WebApp

/** Работает ли приложение внутри Telegram (а не в обычном браузере). */
export const inTelegram = Boolean(tg?.initData)

export function initTelegram(): ColorScheme {
  if (!tg) return 'dark'
  tg.ready()
  tg.expand()
  tg.disableVerticalSwipes?.()
  tg.enableClosingConfirmation?.()
  applyChrome(tg.colorScheme)
  return tg.colorScheme
}

/** Красим системные панели Telegram под фон приложения. */
export function applyChrome(scheme: ColorScheme): void {
  const bg = scheme === 'dark' ? '#060407' : '#f4f1f3'
  try {
    tg?.setHeaderColor(bg)
    tg?.setBackgroundColor(bg)
  } catch {
    /* старые клиенты не поддерживают произвольный цвет */
  }
  document.documentElement.style.setProperty('color-scheme', scheme)
}

export const haptic = {
  tap(): void {
    tg?.HapticFeedback?.impactOccurred('light')
  },
  press(): void {
    tg?.HapticFeedback?.impactOccurred('medium')
  },
  success(): void {
    tg?.HapticFeedback?.notificationOccurred('success')
  },
  error(): void {
    tg?.HapticFeedback?.notificationOccurred('error')
  },
  select(): void {
    tg?.HapticFeedback?.selectionChanged()
  },
}

export function openInvoice(url: string): Promise<InvoiceStatus> {
  return new Promise((resolve) => {
    if (!tg?.openInvoice) {
      window.open(url, '_blank', 'noopener')
      resolve('pending')
      return
    }
    tg.openInvoice(url, (status) => resolve(status))
  })
}

export function openExternal(url: string): void {
  if (url.startsWith('https://t.me/') || url.startsWith('tg://')) {
    tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url, '_blank', 'noopener')
    return
  }
  tg?.openLink ? tg.openLink(url) : window.open(url, '_blank', 'noopener')
}

/** Показывает системную кнопку «назад» и возвращает функцию отписки. */
export function bindBackButton(onClick: () => void): () => void {
  const bb = tg?.BackButton
  if (!bb) return () => {}
  bb.onClick(onClick)
  bb.show()
  return () => {
    bb.offClick(onClick)
    bb.hide()
  }
}
