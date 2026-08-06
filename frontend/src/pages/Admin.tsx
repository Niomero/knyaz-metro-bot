/** Админ-панель: контроль заказов, выручки и операционной нагрузки. */

import { useCallback, useEffect, useState } from 'react'
import { AdminBalanceCard } from '@/components/AdminBalanceCard'
import { EmptyState } from '@/components/EmptyState'
import { SearchField, StatusFilter } from '@/components/Filters'
import { OrderCard } from '@/components/OrderCard'
import { OrderSkeletonList, StatSkeletonGrid } from '@/components/Skeleton'
import { Pressable } from '@/components/Pressable'
import { StatTile } from '@/components/StatTile'
import { useToast } from '@/components/Toast'
import { STATUS_META, STATUS_ORDER } from '@/components/StatusBadge'
import { Emoji } from '@/lib/emoji'
import { useDebounced } from '@/lib/hooks'
import { api, type AdminStats, type Order, type OrderStatus } from '@/lib/api'
import { moneyExact, num, dayShort, ago } from '@/lib/format'

const PAGE = 20

export function Admin() {
  const toast = useToast()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [items, setItems] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [status, setStatus] = useState<OrderStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const query = useDebounced(search)

  const loadStats = useCallback(async () => {
    setStats(await api.adminStats(14))
  }, [])

  const loadOrders = useCallback(
    async (offset: number) => {
      const data = await api.adminOrders({
        status: status === 'all' ? undefined : status,
        search: query || undefined,
        limit: PAGE,
        offset,
      })
      setTotal(data.total)
      setItems((prev) => (offset ? [...prev, ...data.items] : data.items))
    },
    [query, status],
  )

  useEffect(() => {
    let alive = true
    setLoading(true)
    void loadStats()
      .catch(() => alive && toast.error('Не удалось загрузить статистику'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [loadStats, toast])

  useEffect(() => {
    let alive = true
    setOrdersLoading(true)
    void loadOrders(0)
      .catch(() => alive && toast.error('Не удалось загрузить заказы'))
      .finally(() => alive && setOrdersLoading(false))
    return () => {
      alive = false
    }
  }, [loadOrders, toast])

  async function loadMore() {
    setMore(true)
    try {
      await loadOrders(items.length)
    } catch {
      toast.error('Не удалось загрузить ещё')
    } finally {
      setMore(false)
    }
  }

  async function changeStatus(order: Order, next: OrderStatus) {
    if (next === order.status) return
    try {
      const fresh = await api.setStatus(order.order_no, next)
      setItems((prev) => prev.map((item) => (item.order_no === fresh.order_no ? fresh : item)))
      toast.success(`Статус ${order.order_no} обновлён`)
      void loadStats().catch(() => undefined)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось изменить статус')
    }
  }

  const totals = stats?.totals
  const peak = Math.max(...(stats?.daily.map((point) => Number(point.revenue)) ?? [1]), 1)

  return (
    <div className="space-y-5 pt-3 pb-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-blood-300 uppercase">Control room</p>
          <h1 className="mt-1 text-[27px] font-bold tracking-tight">Админ-панель</h1>
        </div>
        <span className="grid h-11 w-11 place-items-center rounded-2xl border border-blood-400/25 bg-blood-500/15">
          <Emoji role="chart" size={22} />
        </span>
      </header>

      <AdminBalanceCard />

      {loading && !stats ? (
        <StatSkeletonGrid count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Выручка" value={moneyExact(totals?.revenue_rub ?? 0)} icon="wallet" accent />
          <StatTile label="Прибыль" value={moneyExact(totals?.profit_rub ?? 0)} icon="chart" />
          <StatTile label="Заказов" value={num(totals?.orders_total ?? 0)} icon="history" />
          <StatTile label="В работе" value={num(totals?.orders_active ?? 0)} icon="rocket" hint={`${num(totals?.uc_sold ?? 0)} UC продано`} />
        </div>
      )}

      {stats && (
        <section className="glass rounded-card space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold">Динамика продаж</h2>
              <p className="mt-0.5 text-[11.5px] text-faint">Последние 14 дней · выручка</p>
            </div>
            <span className="rounded-full border border-hair px-2.5 py-1 text-[11px] text-dim">RUB</span>
          </div>
          <div className="flex h-32 items-end gap-1.5" aria-label="График выручки за последние 14 дней" role="img">
            {stats.daily.map((point) => (
              <div key={point.day} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <div className="relative w-full rounded-t-lg bg-blood-500/15" style={{ height: `${Math.max(8, (Number(point.revenue) / peak) * 100)}%` }}>
                  <div className="absolute inset-0 rounded-t-lg bg-gradient-to-t from-blood-700 to-blood-300 transition-transform duration-300 group-hover:scale-y-105" />
                </div>
                <span className="text-[9px] text-faint">{dayShort(point.day)}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-hair pt-3 text-[11.5px]">
            <div><span className="text-faint">Средний заказ</span><p className="mt-1 tabular-nums text-[14px] font-semibold">{moneyExact(totals?.avg_order_rub ?? 0)}</p></div>
            <div className="text-right"><span className="text-faint">Пользователей</span><p className="mt-1 tabular-nums text-[14px] font-semibold">{num(totals?.users_total ?? 0)}</p></div>
          </div>
        </section>
      )}

      {stats?.recent.length ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2 px-0.5">
            <Emoji role="fire" size={18} />
            <h2 className="text-[16px] font-semibold">Последние покупки</h2>
          </div>
          <div className="space-y-2">
            {stats.recent.slice(0, 3).map((order) => <OrderCard key={order.order_no} order={order} showBuyer />)}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div>
            <h2 className="text-[16px] font-semibold">Все заказы</h2>
            <p className="mt-0.5 text-[11.5px] text-faint">Операционная очередь и ручное управление</p>
          </div>
          <span className="font-mono text-[12px] text-faint">{total}</span>
        </div>
        <SearchField value={search} onChange={setSearch} placeholder="Заказ, UID, username или ID" />
        <StatusFilter value={status} onChange={setStatus} />

        {ordersLoading ? <OrderSkeletonList /> : items.length === 0 ? (
          <EmptyState title="Заказов не найдено" text="Измените фильтр или поисковый запрос." />
        ) : (
          <div className="space-y-3">
            {items.map((order) => (
              <div key={order.order_no} className="space-y-2">
                <OrderCard order={order} showBuyer />
                <label className="glass flex min-h-11 items-center justify-between gap-3 rounded-2xl px-3.5 py-2">
                  <span className="text-[11.5px] text-faint">Изменить статус</span>
                  <select
                    value={order.status}
                    onChange={(event) => void changeStatus(order, event.target.value as OrderStatus)}
                    className="min-h-9 rounded-xl border border-hair bg-transparent px-2 text-[12px] font-medium outline-none"
                    aria-label={`Статус заказа ${order.order_no}`}
                  >
                    {STATUS_ORDER.map((value) => <option key={value} value={value} className="bg-ink-900">{STATUS_META[value].label}</option>)}
                  </select>
                </label>
                <p className="px-1 text-right text-[10.5px] text-faint">{ago(order.created_at)}</p>
              </div>
            ))}
            {items.length < total && <Pressable onClick={loadMore} disabled={more} className="glass w-full rounded-2xl py-3 text-[13.5px] font-medium text-dim">{more ? 'Загружаем…' : 'Показать ещё'}</Pressable>}
          </div>
        )}
      </section>
    </div>
  )
}
