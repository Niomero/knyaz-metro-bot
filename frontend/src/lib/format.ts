/** Форматирование чисел, денег и дат под русскую локаль. */

const RUB = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})

const RUB_EXACT = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
})

const NUM = new Intl.NumberFormat('ru-RU')

const DATE_TIME = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const DATE_SHORT = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'short' })

export const num = (value: number | string): string => NUM.format(Number(value))

export const money = (value: number | string): string => RUB.format(Number(value))

export const moneyExact = (value: number | string): string => RUB_EXACT.format(Number(value))

export const dateTime = (iso: string): string => DATE_TIME.format(new Date(iso))

export const dayShort = (iso: string): string => DATE_SHORT.format(new Date(iso))

/** «5 минут назад» — для карточек последних покупок. */
export function ago(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat('ru-RU', { numeric: 'auto' })
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31557600],
    ['month', 2629800],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, span] of steps) {
    if (seconds >= span) return rtf.format(-Math.round(seconds / span), unit)
  }
  return 'только что'
}

/** Цена за 1 UC — помогает показать выгоду крупных пакетов. */
export const perUc = (value: number): string =>
  `${value.toFixed(2).replace('.', ',')} ₽ / UC`

export const initials = (first?: string | null, last?: string | null): string =>
  ((first?.[0] ?? '') + (last?.[0] ?? '')).toUpperCase() || 'KM'
