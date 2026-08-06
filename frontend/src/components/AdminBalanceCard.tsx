/** Ручное пополнение баланса пользователя из админ-панели. */

import { useEffect, useState } from 'react'
import { Emoji } from '@/lib/emoji'
import { SearchField } from '@/components/Filters'
import { Pressable } from '@/components/Pressable'
import { useToast } from '@/components/Toast'
import { useDebounced } from '@/lib/hooks'
import { api, type AdminUser } from '@/lib/api'
import { moneyExact } from '@/lib/format'

const PRESETS = [300, 500, 1000, 2500, 5000]

function displayName(user: AdminUser): string {
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ')
  return user.username ? `@${user.username}` : name || `ID ${user.id}`
}

export function AdminBalanceCard() {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<AdminUser[]>([])
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const [amount, setAmount] = useState('500')
  const [reason, setReason] = useState('')
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const debounced = useDebounced(query)

  useEffect(() => {
    const value = debounced.trim()
    if (!value) {
      setUsers([])
      return
    }
    let alive = true
    setSearching(true)
    void api.adminUsers({ search: value, limit: 8 })
      .then((items) => {
        if (alive) setUsers(items)
      })
      .catch(() => {
        if (alive) toast.error('Не удалось найти пользователя')
      })
      .finally(() => {
        if (alive) setSearching(false)
      })
    return () => {
      alive = false
    }
  }, [debounced, toast])

  async function submit() {
    if (!selected) {
      toast.error('Сначала выберите пользователя')
      return
    }
    const value = Number(amount.replace(',', '.'))
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Введите корректную сумму')
      return
    }

    setSaving(true)
    try {
      const result = await api.adminBalance({
        user_id: selected.id,
        amount_rub: Math.round(value * 100) / 100,
        reason: reason.trim() || null,
      })
      toast.success(`Зачислено ${moneyExact(result.amount_rub)} пользователю`)
      setSelected(null)
      setQuery('')
      setUsers([])
      setReason('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось пополнить баланс')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="glass-strong relative isolate overflow-hidden rounded-card p-4">
      <span className="absolute inset-0 -z-10 bg-[radial-gradient(100%_120%_at_100%_0%,rgba(226,31,58,0.18),transparent_62%)]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-blood-300 uppercase">Balance desk</p>
          <h2 className="mt-1 text-[18px] font-semibold">Пополнить баланс</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-faint">Выберите пользователя и зачислите средства вручную.</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-blood-400/25 bg-blood-500/15">
          <Emoji role="wallet" size={20} />
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative">
          <SearchField value={query} onChange={(value) => { setQuery(value); setSelected(null) }} placeholder="Telegram ID или username" />
          {searching && <span className="absolute top-3.5 right-4 text-[11px] text-faint">Ищем…</span>}
          {!selected && users.length > 0 && (
            <div className="glass-strong absolute inset-x-0 top-[calc(100%+8px)] z-20 overflow-hidden rounded-2xl border border-hair p-1.5">
              {users.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => { setSelected(user); setQuery(displayName(user)); setUsers([]) }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/8"
                >
                  {user.photo_url ? (
                    <img src={user.photo_url} alt="" className="h-9 w-9 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-blood-500/20 text-[12px] font-bold text-blood-200">TG</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{displayName(user)}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-faint">ID {user.id} · баланс {moneyExact(user.balance)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {selected && (
          <div className="flex items-center gap-3 rounded-2xl border border-blood-400/20 bg-blood-500/10 p-3">
            {selected.photo_url ? (
              <img src={selected.photo_url} alt="" className="h-10 w-10 rounded-xl object-cover" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blood-500/25 text-[12px] font-bold text-blood-100">TG</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{displayName(selected)}</p>
              <p className="mt-0.5 text-[11px] text-faint">ID {selected.id} · текущий баланс {moneyExact(selected.balance)}</p>
            </div>
            <button type="button" onClick={() => { setSelected(null); setQuery('') }} className="rounded-lg px-2 py-1 text-faint" aria-label="Сменить пользователя">✕</button>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-[11.5px] font-medium text-faint">Сумма зачисления, ₽</label>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="glass w-full rounded-2xl px-4 py-3 text-[18px] font-semibold outline-none transition-colors focus:border-blood-400/60"
            placeholder="500"
          />
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {PRESETS.map((value) => (
              <button key={value} type="button" onClick={() => setAmount(String(value))} className="shrink-0 rounded-full border border-hair px-3 py-1.5 text-[11.5px] text-dim transition-colors hover:border-blood-400/50 hover:text-white">
                {moneyExact(value)}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={255}
          rows={2}
          placeholder="Комментарий для аудита (необязательно)"
          className="glass w-full resize-none rounded-2xl px-4 py-3 text-[13px] outline-none placeholder:text-faint focus:border-blood-400/60"
        />

        <Pressable onClick={() => void submit()} disabled={saving || !selected} feedback="press" className="accent-gradient w-full rounded-2xl py-3 text-[13.5px] font-semibold text-white">
          {saving ? 'Зачисляем…' : 'Зачислить на баланс'}
        </Pressable>
        <p className="text-center text-[10.5px] leading-relaxed text-faint">Операция сохраняется в аудите и отправляется в закрытую группу.</p>
      </div>
    </section>
  )
}
