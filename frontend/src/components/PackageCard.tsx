/** Карточка пакета UC. */

import { motion } from 'framer-motion'
import { Emoji } from '@/lib/emoji'
import { Pressable } from '@/components/Pressable'
import { money, num, perUc } from '@/lib/format'
import type { Package } from '@/lib/api'

const TIER: Record<string, { name: string; glow: string; border: string }> = {
  base: { name: 'Base', glow: 'from-white/10', border: 'border-hair' },
  pro: { name: 'Pro', glow: 'from-blood-400/20', border: 'border-blood-400/25' },
  elite: { name: 'Elite', glow: 'from-blood-500/25', border: 'border-blood-400/35' },
  legend: { name: 'Legend', glow: 'from-gold-400/25', border: 'border-gold-400/40' },
}

interface Props {
  pkg: Package
  index: number
  onBuy(pkg: Package): void
}

export function PackageCard({ pkg, index, onBuy }: Props) {
  const tier = TIER[pkg.tier] ?? TIER.base

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 300,
        damping: 30,
        // Каскад: карточки проявляются одна за другой.
        delay: Math.min(index * 0.035, 0.4),
      }}
      whileHover={{ y: -3 }}
      className={`glass rounded-card relative isolate flex flex-col overflow-hidden p-4 ${tier.border}`}
    >
      <span
        className={`absolute inset-x-0 -top-10 -z-10 h-24 bg-gradient-to-b ${tier.glow} to-transparent blur-xl`}
      />

      <div className="flex items-start justify-between gap-2">
        <span className="grid h-11 w-11 place-items-center rounded-2xl border border-hair bg-black/20">
          <Emoji id={pkg.emoji_id} size={26} />
        </span>
        <div className="flex flex-col items-end gap-1">
          {pkg.popular && <Tag text="Хит" tone="blood" />}
          {pkg.best_value && <Tag text="Выгодно" tone="gold" />}
          {!pkg.popular && !pkg.best_value && (
            <span className="text-[10.5px] font-semibold tracking-widest text-faint uppercase">
              {tier.name}
            </span>
          )}
        </div>
      </div>

      <div className="mt-3.5">
        <p className="text-[22px] leading-none font-bold tracking-tight">
          {num(pkg.uc)} <span className="text-[13px] font-semibold text-dim">UC</span>
        </p>
        <p className="mt-1.5 text-[17px] leading-none font-semibold text-gradient">
          {money(pkg.price)}
        </p>
        <p className="mt-1 text-[11px] text-faint">{perUc(pkg.price_per_uc)}</p>
      </div>

      <Pressable
        onClick={() => onBuy(pkg)}
        feedback="press"
        className="accent-gradient mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[13.5px] font-semibold text-white shadow-lg shadow-blood-700/25"
      >
        <Emoji role="cart" size={16} />
        Купить
      </Pressable>
    </motion.article>
  )
}

function Tag({ text, tone }: { text: string; tone: 'blood' | 'gold' }) {
  const cls =
    tone === 'blood'
      ? 'border-blood-400/40 bg-blood-500/20 text-blood-300'
      : 'border-gold-400/40 bg-gold-400/15 text-gold-300'
  return (
    <span
      className={`rounded-full border px-2 py-[2px] text-[10px] font-bold tracking-wide uppercase ${cls}`}
    >
      {text}
    </span>
  )
}
