/** Бейдж статуса заказа — те же цвета и подписи, что в уведомлениях бота. */

import type { OrderStatus } from '@/lib/api'

interface Meta {
  label: string
  dot: string
  ring: string
  glow: string
}

export const STATUS_META: Record<OrderStatus, Meta> = {
  awaiting_payment: {
    label: 'Ожидает оплаты',
    dot: 'bg-amber-400',
    ring: 'text-amber-200 border-amber-400/30',
    glow: 'from-amber-400/20',
  },
  paid: {
    label: 'Оплачен',
    dot: 'bg-sky-400',
    ring: 'text-sky-200 border-sky-400/30',
    glow: 'from-sky-400/20',
  },
  processing: {
    label: 'Выполняется',
    dot: 'bg-orange-400',
    ring: 'text-orange-200 border-orange-400/30',
    glow: 'from-orange-400/20',
  },
  completed: {
    label: 'Выполнен',
    dot: 'bg-emerald-400',
    ring: 'text-emerald-200 border-emerald-400/30',
    glow: 'from-emerald-400/20',
  },
  cancelled: {
    label: 'Отменён',
    dot: 'bg-blood-400',
    ring: 'text-blood-300 border-blood-400/30',
    glow: 'from-blood-400/20',
  },
}

export const STATUS_ORDER: OrderStatus[] = [
  'awaiting_payment',
  'paid',
  'processing',
  'completed',
  'cancelled',
]

export function StatusBadge({
  status,
  size = 'md',
}: {
  status: OrderStatus
  size?: 'sm' | 'md'
}) {
  const meta = STATUS_META[status]
  const pad = size === 'sm' ? 'px-2 py-[3px] text-[11px]' : 'px-2.5 py-1 text-[12px]'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-black/25 font-medium whitespace-nowrap ${meta.ring} ${pad}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  )
}
