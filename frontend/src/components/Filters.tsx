/** Поиск и фильтр по статусу — общие для истории заказов и админ-панели. */

import { motion } from 'framer-motion'
import { Emoji } from '@/lib/emoji'
import { STATUS_META, STATUS_ORDER } from '@/components/StatusBadge'
import { haptic } from '@/lib/telegram'
import type { OrderStatus } from '@/lib/api'

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange(next: string): void
  placeholder: string
}) {
  return (
    <div className="glass flex items-center gap-2.5 rounded-2xl px-4 py-2.5">
      <Emoji role="history" size={17} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
        autoComplete="off"
      />
      {value && (
        <button
          onClick={() => onChange('')}
          aria-label="Очистить"
          className="text-[15px] leading-none text-faint"
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function StatusFilter({
  value,
  onChange,
}: {
  value: OrderStatus | 'all'
  onChange(next: OrderStatus | 'all'): void
}) {
  const options: (OrderStatus | 'all')[] = ['all', ...STATUS_ORDER]
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
      {options.map((option) => {
        const active = value === option
        const label = option === 'all' ? 'Все' : STATUS_META[option].label
        return (
          <button
            key={option}
            onClick={() => {
              haptic.select()
              onChange(option)
            }}
            className={`relative shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
              active ? 'border-transparent text-white' : 'border-hair text-dim'
            }`}
          >
            {active && (
              <motion.span
                layoutId="filter-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="accent-gradient absolute inset-0 -z-10 rounded-full"
              />
            )}
            {label}
          </button>
        )
      })}
    </div>
  )
}
