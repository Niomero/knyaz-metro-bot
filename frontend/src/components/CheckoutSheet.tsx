/** Оформление заказа: PUBG UID, никнейм и подтверждение пакета. */

import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { Emoji } from '@/lib/emoji'
import { Pressable } from '@/components/Pressable'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { api, ApiError, type Order, type Package } from '@/lib/api'
import { money, num, perUc } from '@/lib/format'

const UID_KEY = 'km:pubg-uid'
const NICK_KEY = 'km:pubg-nick'

interface Props {
  pkg: Package | null
  onClose(): void
  onCreated(order: Order): void
}

export function CheckoutSheet({ pkg, onClose, onCreated }: Props) {
  const toast = useToast()
  const [uid, setUid] = useState('')
  const [nick, setNick] = useState('')
  const [busy, setBusy] = useState(false)

  // Реквизиты игрока меняются редко — подставляем прошлые.
  useEffect(() => {
    if (!pkg) return
    setUid(localStorage.getItem(UID_KEY) ?? '')
    setNick(localStorage.getItem(NICK_KEY) ?? '')
  }, [pkg])

  const uidError = useMemo(() => {
    if (!uid) return null
    if (!/^\d+$/.test(uid)) return 'UID состоит только из цифр'
    if (uid.length < 6) return 'Слишком короткий UID'
    return null
  }, [uid])

  const valid = uid.length >= 6 && !uidError

  async function submit() {
    if (!pkg || !valid || busy) return
    setBusy(true)
    try {
      const order = await api.createOrder({
        uc: pkg.uc,
        pubg_uid: uid,
        pubg_nickname: nick.trim() || null,
      })
      localStorage.setItem(UID_KEY, uid)
      if (nick.trim()) localStorage.setItem(NICK_KEY, nick.trim())
      toast.success(`Заказ ${order.order_no} создан`)
      onCreated(order)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Не удалось создать заказ')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={Boolean(pkg)}
      onClose={onClose}
      title="Оформление заказа"
      subtitle="Проверьте игровой ID — UC зачисляются на него безвозвратно."
    >
      {pkg && (
        <div className="space-y-4">
          <div className="glass rounded-card flex items-center gap-3 p-4">
            <span className="grid h-12 w-12 place-items-center rounded-2xl border border-hair bg-black/20">
              <Emoji id={pkg.emoji_id} size={28} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[18px] leading-none font-bold">
                {num(pkg.uc)} <span className="text-[12px] text-dim">UC</span>
              </p>
              <p className="mt-1 text-[11.5px] text-faint">{perUc(pkg.price_per_uc)}</p>
            </div>
            <p className="text-[18px] font-semibold text-gradient">{money(pkg.price)}</p>
          </div>

          <Field
            label="PUBG UID"
            required
            error={uidError}
            hint="Профиль → Основное → ID под ником"
          >
            <input
              value={uid}
              onChange={(e) => setUid(e.target.value.replace(/\D/g, '').slice(0, 32))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="5123456789"
              className="w-full bg-transparent text-[16px] tracking-wide outline-none"
            />
          </Field>

          <Field label="Никнейм" hint="Необязательно — помогает нам проверить аккаунт">
            <input
              value={nick}
              onChange={(e) => setNick(e.target.value.slice(0, 64))}
              autoComplete="off"
              placeholder="KnyazPlayer"
              className="w-full bg-transparent text-[16px] outline-none"
            />
          </Field>

          <Pressable
            onClick={submit}
            disabled={!valid || busy}
            feedback="press"
            className="accent-gradient flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-white shadow-xl shadow-blood-700/30"
          >
            {busy ? (
              <motion.span
                className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white"
                animate={{ rotate: 360 }}
                transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
              />
            ) : (
              <Emoji role="rocket" size={18} />
            )}
            {busy ? 'Создаём заказ…' : `Перейти к оплате · ${money(pkg.price)}`}
          </Pressable>
        </div>
      )}
    </Sheet>
  )
}

function Field({
  label,
  hint,
  error,
  required = false,
  children,
}: {
  label: string
  hint?: string
  error?: string | null
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1 text-[12px] font-medium text-dim">
        {label}
        {required && <span className="text-blood-400">*</span>}
      </span>
      <span
        className={`glass flex items-center rounded-2xl px-4 py-3 ${
          error ? 'border-blood-400/60' : ''
        }`}
      >
        {children}
      </span>
      <span className="mt-1 block text-[11px] text-faint">
        {error ? <span className="text-blood-300">{error}</span> : hint}
      </span>
    </label>
  )
}
