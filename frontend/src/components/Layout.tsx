/** Общая оболочка: страница + нижняя навигация + переходы между экранами. */

import { AnimatePresence, motion } from 'framer-motion'
import { Outlet, useLocation } from 'react-router-dom'
import { TabBar } from '@/components/TabBar'
import { useSession } from '@/store/session'

export function Layout() {
  const { session } = useSession()
  const location = useLocation()

  return (
    <div className="relative z-10 mx-auto flex min-h-full max-w-md flex-col">
      <main className="flex-1 px-4 pt-safe pb-28">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <TabBar isAdmin={Boolean(session?.is_admin)} />
    </div>
  )
}
