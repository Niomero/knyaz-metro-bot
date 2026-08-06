/** Главная: баннер и каталог пакетов UC. */

import { useState } from 'react'
import { Banner } from '@/components/Banner'
import { CheckoutSheet } from '@/components/CheckoutSheet'
import { PackageCard } from '@/components/PackageCard'
import { PackageSkeletonGrid } from '@/components/Skeleton'
import { PaymentSheet } from '@/components/PaymentSheet'
import { Emoji } from '@/lib/emoji'
import type { Order, Package } from '@/lib/api'
import { useSession } from '@/store/session'

export function Home() {
  const { catalog, loading } = useSession()
  const [selected, setSelected] = useState<Package | null>(null)
  const [order, setOrder] = useState<Order | null>(null)

  const packages = catalog?.packages ?? []
  const minPrice = packages.length ? Math.min(...packages.map((p) => p.price)) : undefined

  return (
    <div className="space-y-5 pt-3">
      <Banner packages={packages.length} minPrice={minPrice} />

      <section>
        <header className="mb-3 flex items-center gap-2 px-0.5">
          <Emoji role="diamond" size={20} />
          <h2 className="text-[17px] font-semibold tracking-tight">Пакеты UC</h2>
          <span className="ml-auto text-[11.5px] text-faint">
            {packages.length ? `${packages.length} вариантов` : ''}
          </span>
        </header>

        {loading && !packages.length ? (
          <PackageSkeletonGrid />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {packages.map((pkg, index) => (
              <PackageCard
                key={pkg.uc}
                pkg={pkg}
                index={index}
                onBuy={(p) => setSelected(p)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="glass rounded-card space-y-2.5 p-4">
        <div className="flex items-center gap-2">
          <Emoji role="shield" size={18} />
          <h3 className="text-[14px] font-semibold">Как это работает</h3>
        </div>
        <ol className="space-y-1.5 text-[12.5px] leading-relaxed text-dim">
          <li>1. Выберите пакет и укажите PUBG UID.</li>
          <li>2. Оплатите Telegram Stars или через CryptoBot.</li>
          <li>3. UC зачисляются на аккаунт, статус виден в истории заказов.</li>
        </ol>
      </section>

      <CheckoutSheet
        pkg={selected}
        onClose={() => setSelected(null)}
        onCreated={(created) => {
          setSelected(null)
          setOrder(created)
        }}
      />
      <PaymentSheet order={order} onClose={() => setOrder(null)} />
    </div>
  )
}
