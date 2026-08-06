/** Единое состояние приложения: сессия Telegram, каталог, тема. */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, ApiError, type Catalog, type Session } from '@/lib/api'
import { setEmojiMap, prefetchEmoji } from '@/lib/emoji'
import { applyChrome, inTelegram, tg, type ColorScheme } from '@/lib/telegram'

interface SessionState {
  session: Session | null
  catalog: Catalog | null
  loading: boolean
  error: string | null
  scheme: ColorScheme
  reload(): void
  /** Перечитывает сессию: например, после смены статуса аккаунта. */
  refresh(): Promise<void>
}

const SessionContext = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [scheme, setScheme] = useState<ColorScheme>(tg?.colorScheme ?? 'dark')
  const [nonce, setNonce] = useState(0)

  // Тема Telegram: следим за переключением на светлую/тёмную.
  useEffect(() => {
    const sync = () => {
      const next = tg?.colorScheme ?? 'dark'
      setScheme(next)
      document.documentElement.dataset.theme = next
      applyChrome(next)
    }
    sync()
    tg?.onEvent('themeChanged', sync)
    return () => tg?.offEvent('themeChanged', sync)
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)

    void (async () => {
      try {
        if (!inTelegram) {
          throw new ApiError(401, 'Откройте магазин через Telegram — кнопкой в боте.')
        }
        const [auth, products] = await Promise.all([api.auth(), api.products()])
        if (!alive) return
        setEmojiMap(auth.emoji)
        setSession(auth)
        setCatalog(products)
        prefetchEmoji(['logo', 'cart', 'diamond', 'rocket', 'shield', 'wallet'])
      } catch (err) {
        if (!alive) return
        setError(err instanceof Error ? err.message : 'Не удалось подключиться')
      } finally {
        if (alive) setLoading(false)
      }
    })()

    return () => {
      alive = false
    }
  }, [nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])

  const refresh = useCallback(async () => {
    try {
      setSession(await api.auth())
    } catch {
      /* молча: экран продолжает работать на прежних данных */
    }
  }, [])

  // Обновляем роль после возврата в Telegram WebApp: это важно после выдачи admin-доступа.
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    window.addEventListener("focus", sync)
    document.addEventListener("visibilitychange", sync)
    return () => {
      window.removeEventListener("focus", sync)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [refresh])

  const value = useMemo<SessionState>(
    () => ({ session, catalog, loading, error, scheme, reload, refresh }),
    [session, catalog, loading, error, scheme, reload, refresh],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession вне SessionProvider')
  return ctx
}
