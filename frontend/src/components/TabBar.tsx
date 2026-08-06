/** Нижняя навигация со «стеклянной» подложкой и перетекающим индикатором. */

import { motion } from 'framer-motion'
import { NavLink, useLocation } from 'react-router-dom'
import { Emoji, type EmojiRole } from '@/lib/emoji'
import { haptic } from '@/lib/telegram'

interface Tab {
  to: string
  label: string
  icon: EmojiRole
}

const BASE: Tab[] = [
  { to: '/', label: 'Магазин', icon: 'cart' },
  { to: '/orders', label: 'Заказы', icon: 'history' },
  { to: '/profile', label: 'Профиль', icon: 'profile' },
]

const ADMIN_TAB: Tab = { to: '/admin', label: 'Админ', icon: 'chart' }

export function TabBar({ isAdmin }: { isAdmin: boolean }) {
  const tabs = isAdmin ? [...BASE, ADMIN_TAB] : BASE
  const { pathname } = useLocation()

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 px-3 pb-safe">
      <div
        className="mx-auto flex max-w-md items-center gap-1 rounded-[26px] border border-hair-strong p-1.5 backdrop-blur-2xl"
        style={{ background: 'var(--tab-bg)' }}
      >
        {tabs.map((tab) => {
          const active = tab.to === '/' ? pathname === '/' : pathname.startsWith(tab.to)
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              onClick={() => haptic.select()}
              className="relative flex flex-1 flex-col items-center gap-0.5 rounded-[20px] py-2"
            >
              {active && (
                <motion.span
                  layoutId="tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="accent-gradient absolute inset-0 -z-10 rounded-[20px] shadow-lg shadow-blood-700/30"
                />
              )}
              <Emoji role={tab.icon} size={20} loop={active} />
              <span
                className={`text-[10.5px] font-semibold tracking-tight ${
                  active ? 'text-white' : 'text-dim'
                }`}
              >
                {tab.label}
              </span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
