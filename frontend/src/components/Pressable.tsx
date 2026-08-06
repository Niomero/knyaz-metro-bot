/** Кнопка с ripple-эффектом и tap-анимацией в духе iOS. */

import { motion } from 'framer-motion'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { haptic } from '@/lib/telegram'

interface Drop {
  id: number
  x: number
  y: number
  size: number
}

interface PressableProps {
  children: ReactNode
  onClick?: () => void
  className?: string
  disabled?: boolean
  /** Отдача при нажатии: лёгкая для карточек, средняя для главных действий. */
  feedback?: 'tap' | 'press' | 'none'
  type?: 'button' | 'submit'
  ariaLabel?: string
}

export function Pressable({
  children,
  onClick,
  className = '',
  disabled = false,
  feedback = 'tap',
  type = 'button',
  ariaLabel,
}: PressableProps) {
  const [drops, setDrops] = useState<Drop[]>([])
  const seq = useRef(0)

  const spawn = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const size = Math.max(rect.width, rect.height) * 1.6
    const drop: Drop = {
      id: seq.current++,
      x: event.clientX - rect.left - size / 2,
      y: event.clientY - rect.top - size / 2,
      size,
    }
    setDrops((prev) => [...prev, drop])
    window.setTimeout(
      () => setDrops((prev) => prev.filter((d) => d.id !== drop.id)),
      520,
    )
  }, [])

  return (
    <motion.button
      type={type}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={`relative isolate overflow-hidden ${disabled ? 'opacity-45' : ''} ${className}`}
      onPointerDown={(event) => {
        if (disabled) return
        spawn(event)
        if (feedback === 'tap') haptic.tap()
        if (feedback === 'press') haptic.press()
      }}
      onClick={disabled ? undefined : onClick}
    >
      {drops.map((drop) => (
        <motion.span
          key={drop.id}
          initial={{ opacity: 0.34, scale: 0 }}
          animate={{ opacity: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="pointer-events-none absolute -z-10 rounded-full bg-white"
          style={{ left: drop.x, top: drop.y, width: drop.size, height: drop.size }}
        />
      ))}
      {children}
    </motion.button>
  )
}
