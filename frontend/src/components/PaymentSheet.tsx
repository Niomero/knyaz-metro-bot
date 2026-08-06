/** Оплата заказа: Telegram Stars или CryptoBot. */

import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Emoji } from '@/lib/emoji'
import { Pressable } from '@/components/Pressable'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { api, ApiError, type Order, type PaymentMethod } from '@/lib/api'
import { money, num } from '@/lib/format'
import { haptic, openExternal, openInvoice } from '@/lib/telegram'

interface Props {
  order: Order | null
  onClose(): void
  onPaid?(order: Order): void
}

type Phase = 'choose' | 'waiting' | 'done'

const METHODS: {
  id: PaymentMethod
  title: string
  note: string
  icon: 'star' | 'wallet'
  accent: string
}[] = [
  {
    id: 'stars',
    title: 'Telegram Stars',
    note: 'Оплата внутри Telegram, зачисление мгновенно',
    icon: 'star',
    accent: 'from-amber-300/25 to-amber-500/5',
  },
  {
    id: 'crypto',
    title: 'CryptoBot',
    note: 'USDT, TON и другие криптовалюты',
    icon: 'wallet',
    accent: 'from-sky-300/25 to-sky-500/5',
  },
]

export function PaymentSheet({ order, onClose, onPaid }: Props) {
  const toast = useToast()
  const [phase, setPhase] = useState<Phase>('choose')
  const [busy, setBusy] = useState<PaymentMethod | null>(null)
  const timer = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current)
    timer.current = null
  }, [])

  useEffect(() => {
    if (!order) {
      setPhase('choose')
      setBusy(null)
      stop()
    }
  }, [order, stop])

  useEffect(() => stop, [stop])

  /** Ждём подтверждения от Telegram/CryptoBot — статус меняет бэкенд. */
  const watch = useCallback(
    (orderNo: string) => {
      stop()
      let ticks = 0
      timer.current = window.setInterval(async () => {
        ticks += 1
        try {
          const fresh = await api.order(orderNo)
          if (fresh.status !== 'awaiting_payment') {
            stop()
            setPhase('done')
            haptic.success()
            onPaid?.(fresh)
          }
        } catch {
          /* сеть моргнула — попробуем на следующем тике */
        }
        if (ticks > 60) stop() // ~3 минуты, дальше пользователь обновит сам
      }, 3000)
    },
    [onPaid, stop],
  )

  async function pay(method: PaymentMethod) {
    if (!order || busy) return
    setBusy(method)
    try {
      const invoice = await api.createPayment({ order_no: order.order_no, method })
      if (!invoice.invoice_url) throw new ApiError(502, 'Платёжная ссылка не получена')

      setPhase('waiting')
      watch(order.order_no)

      if (invoice.open_with === 'telegram-invoice') {
        const status = await openInvoice(invoice.invoice_url)
        if (status === 'cancelled') {
          setPhase('choose')
          stop()
        } else if (status === 'failed') {
          setPhase('choose')
          stop()
          toast.error('Платёж не прошёл')
        }
      } else {
        openExternal(invoice.invoice_url)
      }
    } catch (err) {
      setPhase('choose')
      stop()
      toast.error(err instanceof ApiError ? err.message : 'Не удалось создать счёт')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet
      open={Boolean(order)}
      onClose={onClose}
      title={phase === 'done' ? 'Оплата получена' : 'Оплата заказа'}
      subtitle={order ? `Заказ ${order.order_no}` : undefined}
    >
      {order && (
        <div className="space-y-4">
          <div className="glass rounded-card flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[11.5px] tracking-wide text-faint uppercase">К оплате</p>
              <p className="mt-1 text-[26px] leading-none font-bold text-gradient">
                {money(order.price_rub)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[15px] font-semibold">{num(order.uc_amount)} UC</p>
              <p className="mt-1 text-[11.5px] text-faint">UID {order.pubg_uid}</p>
            </div>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {phase === 'choose' && (
              <motion.div
                key="choose"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-3"
              >
                {METHODS.map((method) => (
                  <Pressable
                    key={method.id}
                    onClick={() => pay(method.id)}
                    disabled={busy !== null}
                    feedback="press"
                    className="glass rounded-card relative isolate flex w-full items-center gap-3 overflow-hidden p-4 text-left"
                  >
                    <span
                      className={`absolute inset-0 -z-10 bg-gradient-to-r ${method.accent}`}
                    />
                    <span className="grid h-11 w-11 place-items-center rounded-2xl border border-hair bg-black/25">
                      <Emoji role={method.icon} size={24} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{method.title}</span>
                      <span className="mt-0.5 block text-[11.5px] text-dim">{method.note}</span>
                    </span>
                    {busy === method.id ? (
                      <motion.span
                        className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                      />
                    ) : (
                      <span className="text-[18px] text-faint">›</span>
                    )}
                  </Pressable>
                ))}
                <p className="px-1 text-[11px] leading-relaxed text-faint">
                  Нажимая «оплатить», вы подтверждаете, что UID указан верно. Возврат средств
                  после начисления UC невозможен.
                </p>
              </motion.div>
            )}
            {phase === 'waiting' && (
              <motion.div
                key="waiting"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="glass rounded-card flex flex-col items-center gap-3 p-6 text-center"
              >
                <motion.span
                  className="grid h-16 w-16 place-items-center rounded-full border border-hair-strong"
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <Emoji role="wallet" size={34} />
                </motion.span>
                <p className="text-[15px] font-semibold">Ожидаем подтверждение оплаты</p>
                <p className="text-[12px] leading-relaxed text-dim">
                  Заказ появится в истории сразу после зачисления. Это окно можно закрыть —
                  мы пришлём уведомление.
                </p>
                <Pressable
                  onClick={() => setPhase('choose')}
                  className="mt-1 rounded-2xl border border-hair px-4 py-2 text-[13px] font-medium text-dim"
                >
                  Выбрать другой способ
                </Pressable>
              </motion.div>
            )}

            {phase === 'done' && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                className="glass rounded-card flex flex-col items-center gap-3 p-6 text-center"
              >
                <Emoji role="check" size={56} loop={false} />
                <p className="text-[17px] font-bold">Оплата получена</p>
                <p className="text-[12.5px] leading-relaxed text-dim">
                  {num(order.uc_amount)} UC будут зачислены на UID {order.pubg_uid} в ближайшее
                  время. Статус заказа виден в истории.
                </p>
                <Pressable
                  onClick={onClose}
                  feedback="press"
                  className="accent-gradient mt-1 w-full rounded-2xl py-3 text-[14.5px] font-semibold text-white"
                >
                  Готово
                </Pressable>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Sheet>
  )
}
