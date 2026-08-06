/** Большой баннер главной страницы. */

import { motion } from 'framer-motion'
import { Emoji } from '@/lib/emoji'

export function Banner({ packages, minPrice }: { packages: number; minPrice?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="rounded-sheet relative isolate overflow-hidden border border-hair-strong p-5"
    >
      {/* Слои фона: красный градиент + мягкие световые пятна. */}
      <span className="accent-gradient absolute inset-0 -z-20" />
      <span className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_15%_0%,rgba(255,255,255,0.28),transparent_60%)]" />
      <motion.span
        aria-hidden
        className="absolute -top-16 -right-10 -z-10 h-44 w-44 rounded-full bg-gold-400/25 blur-3xl"
        animate={{ scale: [1, 1.18, 1], opacity: [0.5, 0.85, 0.5] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-black/25 backdrop-blur-md">
          <Emoji role="logo" size={30} />
        </span>
        <div className="min-w-0">
          <h1 className="text-[30px] leading-[1.05] font-bold tracking-tight text-white drop-shadow-sm">
            Knyaz Metro
          </h1>
          <p className="mt-1 text-[14px] leading-snug font-medium text-white/80">
            Лучший магазин UC для PUBG&nbsp;Mobile.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Chip icon="rocket" text="Начисление за минуты" />
        <Chip icon="shield" text="Безопасно" />
        {minPrice !== undefined && <Chip icon="wallet" text={`от ${minPrice} ₽`} />}
        <Chip icon="diamond" text={`${packages} пакетов`} />
      </div>
    </motion.section>
  )
}

function Chip({ icon, text }: { icon: 'rocket' | 'shield' | 'wallet' | 'diamond'; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-2.5 py-1 text-[11.5px] font-medium text-white/90 backdrop-blur-md">
      <Emoji role={icon} size={14} />
      {text}
    </span>
  )
}
