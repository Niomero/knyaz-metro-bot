/** Плитка с одной метрикой: профиль и админ-панель. */

import { motion } from 'framer-motion'
import { Emoji, type EmojiRole } from '@/lib/emoji'

interface Props {
  label: string
  value: string
  icon?: EmojiRole
  hint?: string
  accent?: boolean
  index?: number
}

export function StatTile({ label, value, icon, hint, accent = false, index = 0 }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28, delay: index * 0.04 }}
      className={`rounded-card relative isolate overflow-hidden p-4 ${
        accent ? 'border border-blood-400/30' : 'glass'
      }`}
    >
      {accent && (
        <>
          <span className="accent-gradient absolute inset-0 -z-20 opacity-90" />
          <span className="absolute inset-0 -z-10 bg-[radial-gradient(100%_80%_at_10%_0%,rgba(255,255,255,0.22),transparent_65%)]" />
        </>
      )}
      <div className="flex items-center gap-2">
        {icon && <Emoji role={icon} size={18} />}
        <p
          className={`text-[11.5px] font-medium tracking-wide uppercase ${
            accent ? 'text-white/75' : 'text-faint'
          }`}
        >
          {label}
        </p>
      </div>
      <p
        className={`mt-2 text-[21px] leading-none font-bold tracking-tight ${
          accent ? 'text-white' : ''
        }`}
      >
        {value}
      </p>
      {hint && (
        <p className={`mt-1 text-[11px] ${accent ? 'text-white/65' : 'text-faint'}`}>{hint}</p>
      )}
    </motion.div>
  )
}
