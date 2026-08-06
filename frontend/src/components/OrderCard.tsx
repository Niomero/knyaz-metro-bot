/** Карточка заказа для истории и админ-панели. */

import { motion } from 'framer-motion'
import { Emoji } from '@/lib/emoji'
import { StatusBadge } from '@/components/StatusBadge'
import { dateTime, money, num } from '@/lib/format'
import type { Order } from '@/lib/api'

const METHOD: Record<string, string> = {
  stars: 'Telegram Stars',
  crypto: 'CryptoBot',
}

interface Props {
  order: Order
  index?: number
  /** Показывает Telegram ID покупателя — нужно только админу. */
  showBuyer?: boolean
  onClick?(order: Order): void
}

export function OrderCard({ order, index = 0, showBuyer = false, onClick }: Props) {
  const interactive = Boolean(onClick)
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30, delay: Math.min(index * 0.03, 0.3) }}
      whileTap={interactive ? { scale: 0.985 } : undefined}
      onClick={() => onClick?.(order)}
      className={`glass rounded-card p-4 ${interactive ? 'cursor-pointer' : ''}`}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] tracking-tight text-dim">{order.order_no}</span>
        <StatusBadge status={order.status} size="sm" />
      </header>

      <div className="mt-3 flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-hair bg-black/20">
          <Emoji role="diamond" size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] leading-none font-semibold">
            {num(order.uc_amount)} <span className="text-[12px] text-dim">UC</span>
          </p>
          <p className="mt-1 truncate text-[12px] text-dim">
            UID {order.pubg_uid}
            {order.pubg_nickname ? ` · ${order.pubg_nickname}` : ''}
          </p>
        </div>
        <p className="text-[16px] font-semibold whitespace-nowrap">{money(order.price_rub)}</p>
      </div>

      <footer className="mt-3 flex items-center justify-between gap-2 border-t border-hair pt-2.5 text-[11.5px] text-faint">
        <span>{dateTime(order.created_at)}</span>
        <span className="flex items-center gap-2">
          {showBuyer && order.user && (
            <span className="truncate">
              {order.user.username ? `@${order.user.username}` : `ID ${order.user.id}`}
            </span>
          )}
          {order.payment_method && <span>{METHOD[order.payment_method]}</span>}
        </span>
      </footer>
    </motion.article>
  )
}
