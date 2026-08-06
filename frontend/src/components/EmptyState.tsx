/** Пустое состояние списка. */

import { motion } from 'framer-motion'
import { Emoji, type EmojiRole } from '@/lib/emoji'

export function EmptyState({
  icon = 'history',
  title,
  text,
}: {
  icon?: EmojiRole
  title: string
  text?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-card flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <Emoji role={icon} size={44} />
      <p className="text-[15px] font-semibold">{title}</p>
      {text && <p className="text-[12.5px] leading-relaxed text-dim">{text}</p>}
    </motion.div>
  )
}
