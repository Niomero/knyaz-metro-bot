/** Telegram Premium custom emoji: Lottie-анимации вместо обычных символов. */

import { useEffect, useRef, useState } from 'react'
import type { AnimationItem } from 'lottie-web'

export type EmojiRole =
  | 'logo'
  | 'fire'
  | 'crown'
  | 'rocket'
  | 'star'
  | 'diamond'
  | 'cart'
  | 'profile'
  | 'history'
  | 'shield'
  | 'chart'
  | 'wallet'
  | 'check'

/** Значения дублируют backend/app/catalog.py: интерфейс не ждёт ответа API. */
export const EMOJI_IDS: Record<EmojiRole, string> = {
  logo: '5336998483100461857',
  fire: '5332757503543373582',
  crown: '5332572076920298887',
  rocket: '5330094327467113707',
  star: '5330250874730082574',
  diamond: '5330131564833568029',
  cart: '5332662082254954779',
  profile: '5330194932781050507',
  history: '5330522514231684724',
  shield: '5330151948748354341',
  chart: '5332289648460853008',
  wallet: '5332314323047964261',
  check: '5330558213999847674',
}

const FALLBACK: Record<EmojiRole, string> = {
  logo: '🏆',
  fire: '🔥',
  crown: '👑',
  rocket: '🚀',
  star: '⭐',
  diamond: '💎',
  cart: '🛒',
  profile: '👤',
  history: '🧾',
  shield: '🛡',
  chart: '📊',
  wallet: '💰',
  check: '✅',
}

let overrides: Partial<Record<string, string>> = {}

/** Карта ролей приходит с бэкенда вместе с сессией — уважаем её. */
export function setEmojiMap(map: Record<string, string>): void {
  overrides = map
}

export const emojiId = (role: EmojiRole): string => overrides[role] ?? EMOJI_IDS[role]

const cache = new Map<string, unknown>()
const inflight = new Map<string, Promise<unknown | null>>()
const failed = new Set<string>()

async function loadLottie(id: string): Promise<unknown | null> {
  if (cache.has(id)) return cache.get(id)
  if (failed.has(id)) return null
  const existing = inflight.get(id)
  if (existing) return existing

  const promise = fetch(`/api/emoji/${id}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((data) => {
      cache.set(id, data)
      return data as unknown
    })
    .catch(() => {
      failed.add(id)
      return null
    })
    .finally(() => inflight.delete(id))

  inflight.set(id, promise)
  return promise
}

// lottie-web тяжёлый — грузим его один раз и только когда emoji реально нужен.
let lottiePromise: Promise<typeof import('lottie-web').default> | null = null
function lottie() {
  lottiePromise ??= import('lottie-web').then((m) => m.default)
  return lottiePromise
}
export interface EmojiProps {
  /** Роль в интерфейсе; либо передайте готовый custom_emoji_id. */
  role?: EmojiRole
  id?: string
  size?: number
  loop?: boolean
  className?: string
  /** Текстовый резерв, пока анимация грузится или если она недоступна. */
  fallback?: string
}

export function Emoji({
  role,
  id,
  size = 22,
  loop = true,
  className = '',
  fallback,
}: EmojiProps) {
  const target = id ?? (role ? emojiId(role) : '')
  const text = fallback ?? (role ? FALLBACK[role] : '·')
  const host = useRef<HTMLSpanElement | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!target) return
    let anim: AnimationItem | null = null
    let alive = true
    let observer: IntersectionObserver | null = null

    void (async () => {
      const data = await loadLottie(target)
      if (!alive || !data || !host.current) return
      const player = await lottie()
      if (!alive || !host.current) return

      anim = player.loadAnimation({
        container: host.current,
        renderer: 'svg',
        loop,
        autoplay: true,
        animationData: structuredClone(data) as object,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          progressiveLoad: true,
        },
      })
      setReady(true)

      // Экономим батарею: анимация крутится только пока видна.
      observer = new IntersectionObserver(
        ([entry]) => (entry?.isIntersecting ? anim?.play() : anim?.pause()),
        { rootMargin: '80px' },
      )
      observer.observe(host.current)
    })()

    return () => {
      alive = false
      observer?.disconnect()
      anim?.destroy()
      setReady(false)
    }
  }, [target, loop])

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center align-middle ${className}`}
      style={{ width: size, height: size, lineHeight: 0 }}
      aria-hidden="true"
    >
      <span ref={host} className="absolute inset-0" />
      {!ready && (
        <span style={{ fontSize: size * 0.92, lineHeight: 1 }} className="select-none">
          {text}
        </span>
      )}
    </span>
  )
}

/** Прогрев: тянет анимации заранее, чтобы первый экран не мигал. */
export function prefetchEmoji(roles: EmojiRole[]): void {
  for (const role of roles) void loadLottie(emojiId(role))
}
