/** Детали заказа: полные реквизиты, платежи и таймлайн статусов. */

import { Emoji } from '@/lib/emoji'
import { Pressable } from '@/components/Pressable'
import { Sheet } from '@/components/Sheet'
import { StatusBadge } from '@/components/StatusBadge'
import { dateTime, money, moneyExact, num } from '@/lib/format'
import type { Order } from '@/lib/api'

const METHOD: Record<string, string> = { stars: 'Telegram Stars', crypto: 'CryptoBot' }

interface Props {
  order: Order | null
  onClose(): void
  onPay?(order: Order): void
}

export function OrderDetailSheet({ order, onClose, onPay }: Props) {
  return (
    <Sheet
      open={Boolean(order)}
      onClose={onClose}
      title={order ? `Заказ ${order.order_no}` : ''}
      subtitle={order ? dateTime(order.created_at) : undefined}
    >
      {order && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <StatusBadge status={order.status} />
            <span className="text-[20px] font-bold text-gradient">
              {money(order.price_rub)}
            </span>
          </div>

          <div className="glass rounded-card divide-y divide-[var(--border)] px-4">
            <Row label="Пакет" value={`${num(order.uc_amount)} UC`} />
            <Row label="PUBG UID" value={order.pubg_uid} mono />
            {order.pubg_nickname && <Row label="Никнейм" value={order.pubg_nickname} />}
            {order.payment_method && (
              <Row label="Способ оплаты" value={METHOD[order.payment_method]} />
            )}
            {order.paid_at && <Row label="Оплачен" value={dateTime(order.paid_at)} />}
            {order.completed_at && (
              <Row label="Выполнен" value={dateTime(order.completed_at)} />
            )}
          </div>

          {order.admin_note && (
            <div className="glass rounded-card flex gap-2.5 p-4">
              <Emoji role="shield" size={18} />
              <p className="text-[12.5px] leading-relaxed text-dim">{order.admin_note}</p>
            </div>
          )}

          {order.payments.length > 0 && (
            <section>
              <h3 className="mb-2 px-1 text-[12px] font-medium tracking-wide text-faint uppercase">
                Платежи
              </h3>
              <div className="space-y-2">
                {order.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium">
                        {METHOD[payment.method] ?? payment.method}
                      </p>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {dateTime(payment.created_at)} · {payment.status}
                      </p>
                    </div>
                    <p className="text-[13px] font-semibold whitespace-nowrap">
                      {payment.currency === 'XTR'
                        ? `${num(payment.amount)} ⭐`
                        : `${num(payment.amount)} ${payment.currency}`}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {order.status === 'awaiting_payment' && onPay && (
            <Pressable
              onClick={() => onPay(order)}
              feedback="press"
              className="accent-gradient flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-white shadow-xl shadow-blood-700/30"
            >
              <Emoji role="wallet" size={18} />
              Оплатить {moneyExact(order.price_rub)}
            </Pressable>
          )}
        </div>
      )}
    </Sheet>
  )
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-[12.5px] text-dim">{label}</span>
      <span className={`text-[13.5px] font-medium ${mono ? 'font-mono tracking-tight' : ''}`}>
        {value}
      </span>
    </div>
  )
}
