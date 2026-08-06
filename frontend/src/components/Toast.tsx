/** Всплывающие уведомления поверх интерфейса. */

import { AnimatePresence, motion } from 'framer-motion'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Emoji } from '@/lib/emoji'
import { haptic } from '@/lib/telegram'

type ToastKind = 'success' | 'error' | 'info'

interface Toast {
  id: number
  kind: ToastKind
  text: string
}

interface ToastApi {
  success(text: string): void
  error(text: string): void
  info(text: string): void
}

const ToastContext = createContext<ToastApi | null>(null)

const ACCENT: Record<ToastKind, string> = {
  success: 'from-emerald-400/25 to-emerald-600/10',
  error: 'from-blood-400/30 to-blood-700/10',
  info: 'from-white/15 to-white/5',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])

  const push = useCallback((kind: ToastKind, text: string) => {
    const id = Date.now() + Math.random()
    setItems((prev) => [...prev.slice(-2), { id, kind, text }])
    if (kind === 'success') haptic.success()
    if (kind === 'error') haptic.error()
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3600)
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (text) => push('success', text),
      error: (text) => push('error', text),
      info: (text) => push('info', text),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 px-4 pt-safe">
        <AnimatePresence initial={false}>
          {items.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -28, scale: 0.94 }}
              animate={{ opacity: 1, y: 12, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="glass-strong relative isolate flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl px-4 py-3"
            >
              <span
                className={`absolute inset-0 -z-10 rounded-2xl bg-gradient-to-r ${ACCENT[toast.kind]}`}
              />
              <Emoji
                role={toast.kind === 'error' ? 'shield' : toast.kind === 'success' ? 'check' : 'star'}
                size={20}
              />
              <span className="text-[13px] leading-snug font-medium">{toast.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast вне ToastProvider')
  return ctx
}
