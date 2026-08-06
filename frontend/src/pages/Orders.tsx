/** История заказов: поиск, фильтр по статусу, детали и доплата. */

import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { SearchField, StatusFilter } from '@/components/Filters'
import { OrderCard } from '@/components/OrderCard'
import { OrderDetailSheet } from '@/components/OrderDetailSheet'
import { OrderSkeletonList } from '@/components/Skeleton'
import { PaymentSheet } from '@/components/PaymentSheet'
import { Pressable } from '@/components/Pressable'
import { useToast } from '@/components/Toast'
import { Emoji } from '@/lib/emoji'
import { useDebounced } from '@/lib/hooks'
import { api, type Order, type OrderStatus } from '@/lib/api'

const PAGE = 20

export function Orders() {
  const toast = useToast()
  const [items, setItems] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [status, setStatus] = useState<OrderStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const query = useDebounced(search)

  const [detail, setDetail] = useState<Order | null>(null)
  const [paying, setPaying] = useState<Order | null>(null)

  const load = useCallback(
    async (offset: number) => {
      const data = await api.orders({
        status: status === 'all' ? undefined : status,
        search: query || undefined,
        limit: PAGE,
        offset,
      })
      setTotal(data.total)
      setItems((prev) => (offset ? [...prev, ...data.items] : data.items))
    },
    [status, query],
  )

  useEffect(() => {
    let alive = true
    setLoading(true)
    void load(0)
      .catch(() => alive && toast.error('Не удалось загрузить заказы'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [load, toast])

  async function loadMore() {
    setMore(true)
    try {
      await load(items.length)
    } catch {
      toast.error('Не удалось загрузить ещё')
    } finally {
      setMore(false)
    }
  }

  /** После оплаты подменяем заказ в списке, не перезагружая экран. */
  const patch = useCallback((fresh: Order) => {
    setItems((prev) => prev.map((o) => (o.order_no === fresh.order_no ? fresh : o)))
    setDetail((prev) => (prev?.order_no === fresh.order_no ? fresh : prev))
  }, [])

  return (
    <div className="space-y-4 pt-3">
      <header className="flex items-center gap-2 px-0.5">
        <Emoji role="history" size={24} />
        <h1 className="text-[24px] font-bold tracking-tight">Мои заказы</h1>
        {total > 0 && <span className="ml-auto text-[12px] text-faint">{total}</span>}
      </header>

      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Номер заказа, UID или ник"
      />
      <StatusFilter value={status} onChange={setStatus} />

      {loading ? (
        <OrderSkeletonList />
      ) : items.length === 0 ? (
        <EmptyState
          title="Заказов пока нет"
          text={
            query || status !== 'all'
              ? 'Попробуйте изменить фильтры или поисковый запрос.'
              : 'Выберите пакет UC на главной — история появится здесь.'
          }
        />
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {items.map((order, index) => (
              <OrderCard
                key={order.order_no}
                order={order}
                index={index}
                onClick={setDetail}
              />
            ))}
          </AnimatePresence>

          {items.length < total && (
            <Pressable
              onClick={loadMore}
              disabled={more}
              className="glass w-full rounded-2xl py-3 text-[13.5px] font-medium text-dim"
            >
              {more ? 'Загружаем…' : 'Показать ещё'}
            </Pressable>
          )}
        </div>
      )}

      <OrderDetailSheet
        order={detail}
        onClose={() => setDetail(null)}
        onPay={(order) => {
          setDetail(null)
          setPaying(order)
        }}
      />
      <PaymentSheet order={paying} onClose={() => setPaying(null)} onPaid={patch} />
    </div>
  )
}
