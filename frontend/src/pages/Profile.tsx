/** Профиль: аккаунт Telegram, покупки и служебные показатели. */

import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pressable } from '@/components/Pressable'
import { StatSkeletonGrid } from '@/components/Skeleton'
import { StatTile } from '@/components/StatTile'
import { TopUpSheet } from '@/components/TopUpSheet'
import { useToast } from '@/components/Toast'
import { Emoji } from '@/lib/emoji'
import { api, type Profile as ProfileData } from '@/lib/api'
import { initials, money, moneyExact, num } from '@/lib/format'
import { openExternal } from '@/lib/telegram'
import { useSession } from '@/store/session'

const ROLE_LABEL: Record<string, string> = { owner: 'Владелец', admin: 'Администратор' }

export function Profile() {
  const { session } = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<ProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [topUpOpen, setTopUpOpen] = useState(false)

  useEffect(() => {
    let alive = true
    api
      .profile()
      .then((profile) => alive && setData(profile))
      .catch(() => alive && toast.error('Не удалось загрузить профиль'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [toast])

  const user = data?.user ?? session?.user
  const stats = data?.stats
  const blocked = user?.status === 'blocked'

  return (
    <div className="space-y-4 pt-3">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
        className="rounded-sheet relative isolate overflow-hidden border border-hair-strong p-5"
      >
        <span className="accent-gradient absolute inset-0 -z-20 opacity-95" />
        <span className="absolute inset-0 -z-10 bg-[radial-gradient(110%_85%_at_85%_0%,rgba(255,255,255,0.25),transparent_60%)]" />

        <div className="flex items-center gap-4">
          <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border border-white/25 bg-black/30">
            {user?.photo_url ? (
              <img
                src={user.photo_url}
                alt=""
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-[20px] font-bold text-white">
                {initials(user?.first_name, user?.last_name)}
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[20px] leading-tight font-bold text-white">
              {[user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Игрок'}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-white/75">
              {user?.username ? `@${user.username}` : 'без username'}
            </p>
            <p className="mt-1 font-mono text-[11.5px] text-white/60">ID {user?.id ?? '—'}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {user?.is_premium && <Chip icon="star" text="Telegram Premium" />}
          {data?.role && <Chip icon="crown" text={ROLE_LABEL[data.role] ?? data.role} />}
          <Chip icon="shield" text={blocked ? 'Аккаунт заблокирован' : 'Аккаунт активен'} />
        </div>
      </motion.section>
      {loading && !stats ? (
        <StatSkeletonGrid count={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatTile
              label="Сумма покупок"
              value={money(stats?.spent_total ?? 0)}
              icon="wallet"
              accent
              index={0}
            />
            <StatTile
              label="Всего UC"
              value={num(stats?.uc_total ?? 0)}
              icon="diamond"
              index={1}
            />
            <StatTile
              label="Всего заказов"
              value={num(stats?.orders_total ?? 0)}
              icon="history"
              index={2}
            />
            <StatTile
              label="Выполнено"
              value={num(stats?.orders_completed ?? 0)}
              icon="check"
              index={3}
            />
            <StatTile
              label="Активных"
              value={num(stats?.orders_active ?? 0)}
              icon="rocket"
              hint="Оплачены и в работе"
              index={4}
            />
            <StatTile
              label="Баланс"
              value={moneyExact(user?.balance ?? 0)}
              icon="star"
              hint="Бонусный счёт"
              index={5}
            />
          </div>

          {data?.shop_profit !== null && data?.shop_profit !== undefined && (
            <StatTile
              label="Прибыль магазина"
              value={moneyExact(data.shop_profit)}
              icon="chart"
              hint="Видно только администраторам"
              accent
            />
          )}
          <Pressable
            onClick={() => setTopUpOpen(true)}
            className="accent-gradient flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-white shadow-xl shadow-blood-700/25"
          >
            <Emoji role="wallet" size={22} />
            <span className="flex-1">
              <span className="block text-[14px] font-semibold">Пополнить баланс</span>
              <span className="mt-0.5 block text-[11px] text-white/70">Telegram Stars или CryptoBot</span>
            </span>
            <span className="text-[17px] text-white/70">›</span>
          </Pressable>

          {data?.topups?.length ? (
            <section className="glass rounded-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">Пополнения</h2>
                <Emoji role="wallet" size={18} />
              </div>
              <div className="space-y-2">
                {data.topups.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 border-b border-hair pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="text-[13px] font-medium">{moneyExact(item.amount_rub)}</p>
                      <p className="mt-0.5 text-[11px] text-faint">{item.method === 'stars' ? 'Telegram Stars' : 'CryptoBot'}</p>
                    </div>
                    <span className={item.status === 'paid' ? 'text-[11px] text-emerald-300' : item.status === 'pending' ? 'text-[11px] text-amber-200' : 'text-[11px] text-faint'}>
                      {item.status === 'paid' ? 'Зачислено' : item.status === 'pending' ? 'Ожидает оплаты' : item.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <div className="space-y-2.5">
            <Pressable
              onClick={() => navigate('/orders')}
              className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
            >
              <Emoji role="history" size={20} />
              <span className="flex-1 text-[14px] font-medium">История заказов</span>
              <span className="text-[17px] text-faint">›</span>
            </Pressable>

            {(data?.is_admin || session?.is_admin) && (
              <Pressable
                onClick={() => navigate('/admin')}
                className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
              >
                <Emoji role="chart" size={20} />
                <span className="flex-1 text-[14px] font-medium">Админ-панель</span>
                <span className="text-[17px] text-faint">›</span>
              </Pressable>
            )}

            {session?.channel_url && (
              <Pressable
                onClick={() => openExternal(session.channel_url)}
                className="glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
              >
                <Emoji role="rocket" size={20} />
                <span className="flex-1 text-[14px] font-medium">Наш канал</span>
                <span className="text-[17px] text-faint">↗</span>
              </Pressable>
            )}
          </div>

          <p className="px-1 pb-2 text-center text-[11px] text-faint">
            Knyaz Metro · создано при поддержке @NeverProjects
          </p>
        </>
      )}
      <TopUpSheet
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        onPaid={() => {
          void api.profile().then(setData)
        }}
      />
    </div>
  )
}

function Chip({
  icon,
  text,
}: {
  icon: 'star' | 'crown' | 'shield'
  text: string
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-2.5 py-1 text-[11.5px] font-medium text-white/90 backdrop-blur-md">
      <Emoji role={icon} size={14} />
      {text}
    </span>
  )
}
