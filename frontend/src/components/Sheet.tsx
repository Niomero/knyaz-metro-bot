/** Модальное окно-«шторка» снизу: перетаскивается вниз, закрывается свайпом. */

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, type ReactNode } from 'react'
import { haptic } from '@/lib/telegram'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  /** Подпись под заголовком — обычно поясняет шаг оформления. */
  subtitle?: ReactNode
}

export function Sheet({ open, onClose, title, subtitle, children }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-40 flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <button
            aria-label="Закрыть"
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-md"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 700) {
                haptic.tap()
                onClose()
              }
            }}
            className="glass-strong rounded-sheet relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-b-none px-5 pt-3 pb-safe no-scrollbar"
          >
            <div className="sticky top-0 z-10 -mx-5 mb-1 bg-[var(--surface-strong)] px-5 pb-3 backdrop-blur-xl">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/25" />
              {title && (
                <h2 className="text-[20px] leading-tight font-semibold tracking-tight">
                  {title}
                </h2>
              )}
              {subtitle && <p className="mt-1 text-[13px] text-dim">{subtitle}</p>}
            </div>
            <div className="pb-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
