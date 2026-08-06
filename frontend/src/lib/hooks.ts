/** Мелкие переиспользуемые хуки. */

import { useEffect, useState } from 'react'
import { bindBackButton } from '@/lib/telegram'

/** Отложенное значение: не дёргаем API на каждый символ поиска. */
export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

/** Системная кнопка «назад» Telegram, пока условие истинно. */
export function useBackButton(active: boolean, onBack: () => void): void {
  useEffect(() => {
    if (!active) return
    return bindBackButton(onBack)
  }, [active, onBack])
}
