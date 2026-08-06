/** Клиент REST API. Авторизация — initData Telegram WebApp в заголовке. */

import { tg } from './telegram'

export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'processing'
  | 'completed'
  | 'cancelled'

export type PaymentMethod = 'stars' | 'crypto'
export type PaymentState = 'pending' | 'paid' | 'failed' | 'expired'
export type AdminRole = 'owner' | 'admin'

export interface Package {
  uc: number
  price: number
  tier: string
  emoji_id: string
  popular: boolean
  best_value: boolean
  price_per_uc: number
}

export interface Catalog {
  currency: string
  packages: Package[]
  emoji: Record<string, string>
}

export interface User {
  id: number
  username: string | null
  first_name: string | null
  last_name: string | null
  photo_url: string | null
  is_premium: boolean
  status: 'active' | 'blocked'
  balance: string
  total_spent: string
  created_at: string
}

export interface Session {
  user: User
  is_admin: boolean
  role: AdminRole | null
  channel_url: string
  emoji: Record<string, string>
}

export interface Payment {
  id: number
  method: PaymentMethod
  status: PaymentState
  amount: string
  currency: string
  amount_rub: string
  invoice_url: string | null
  created_at: string
  paid_at: string | null
}

export interface OrderBuyer {
  id: number
  username: string | null
  first_name: string | null
  last_name: string | null
  photo_url: string | null
}

export interface Order {
  id: number
  order_no: string
  uc_amount: number
  price_rub: string
  pubg_uid: string
  pubg_nickname: string | null
  status: OrderStatus
  payment_method: PaymentMethod | null
  admin_note: string | null
  created_at: string
  paid_at: string | null
  completed_at: string | null
  payments: Payment[]
  user: OrderBuyer | null
}

export interface OrderList {
  items: Order[]
  total: number
}

export interface AdminUser {
  id: number
  username: string | null
  first_name: string | null
  last_name: string | null
  photo_url: string | null
  status: 'active' | 'blocked'
  balance: string
  created_at: string
}

export interface AdminBalanceAdjustment {
  id: number
  user_id: number
  admin_id: number
  amount_rub: string
  balance_before: string
  balance_after: string
  reason: string | null
  created_at: string
}

export interface ProfileStats {
  orders_total: number
  orders_completed: number
  orders_active: number
  uc_total: number
  spent_total: string
}

export interface BalanceTopUp {
  id: number
  method: PaymentMethod
  status: PaymentState
  amount: string
  currency: string
  amount_rub: string
  invoice_url: string | null
  created_at: string
  paid_at: string | null
}

export interface Profile {
  user: User
  stats: ProfileStats
  is_admin: boolean
  role: AdminRole | null
  shop_profit: string | null
  topups: BalanceTopUp[]
}

export interface TopUpInvoice {
  id: number
  method: PaymentMethod
  amount: string
  currency: string
  amount_rub: string
  invoice_url: string | null
  open_with: "telegram-invoice" | "external-link"
}

export interface Invoice {
  payment_id: number
  method: PaymentMethod
  amount: string
  currency: string
  amount_rub: string
  invoice_url: string | null
  open_with: 'telegram-invoice' | 'external-link'
}

export interface DayPoint {
  day: string
  orders: number
  completed: number
  revenue: string
  profit: string
  uc_sold: number
}

export interface AdminTotals {
  orders_total: number
  orders_completed: number
  orders_active: number
  orders_cancelled: number
  revenue_rub: string
  profit_rub: string
  balance_rub: string
  uc_sold: number
  users_total: number
  avg_order_rub: string
}

export interface AdminStats {
  totals: AdminTotals
  daily: DayPoint[]
  top_packages: { uc: number; count: number; revenue: number }[]
  recent: Order[]
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const BASE = '/api'

async function request<T>(
  path: string,
  init: RequestInit & { query?: Record<string, string | number | undefined> } = {},
): Promise<T> {
  const { query, ...rest } = init
  const url = new URL(BASE + path, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }

  const headers = new Headers(rest.headers)
  headers.set('Accept', 'application/json')
  if (rest.body) headers.set('Content-Type', 'application/json')
  const initData = tg?.initData
  if (initData) headers.set('Authorization', `tma ${initData}`)

  const resp = await fetch(url, { ...rest, headers })
  if (resp.status === 204) return undefined as T
  const text = await resp.text()
  const body = text ? JSON.parse(text) : null

  if (!resp.ok) {
    const detail = body?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail) && detail[0]?.msg
          ? String(detail[0].msg)
          : `Ошибка ${resp.status}`
    throw new ApiError(resp.status, message)
  }
  return body as T
}

export const api = {
  auth: () => request<Session>('/auth', { method: 'POST' }),
  products: () => request<Catalog>('/products'),
  profile: () => request<Profile>('/profile'),

  createOrder: (payload: { uc: number; pubg_uid: string; pubg_nickname?: string | null }) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify(payload) }),

  orders: (query: { status?: string; search?: string; limit?: number; offset?: number }) =>
    request<OrderList>('/orders', { query }),

  order: (orderNo: string) => request<Order>(`/orders/${orderNo}`),

  createPayment: (payload: { order_no: string; method: PaymentMethod }) =>
    request<Invoice>('/payments', { method: 'POST', body: JSON.stringify(payload) }),

  createTopUp: (payload: { amount_rub: number; method: PaymentMethod }) =>
    request<TopUpInvoice>('/balance/topups', { method: 'POST', body: JSON.stringify(payload) }),

  topupStatus: (id: number) => request<BalanceTopUp>('/balance/topups/' + id),

  adminUsers: (query: { search?: string; limit?: number }) =>
    request<AdminUser[]>('/admin/users', { query }),

  adminBalance: (payload: { user_id: number; amount_rub: number; reason?: string | null }) =>
    request<AdminBalanceAdjustment>('/admin/balance-adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminStats: (days = 14) => request<AdminStats>('/admin/stats', { query: { days } }),

  adminOrders: (query: {
    status?: string
    search?: string
    limit?: number
    offset?: number
  }) => request<OrderList>('/admin/orders', { query }),

  setStatus: (orderNo: string, status: OrderStatus, note?: string) =>
    request<Order>(`/admin/orders/${orderNo}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note: note ?? null }),
    }),
}
