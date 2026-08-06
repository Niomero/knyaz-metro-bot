import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { ToastProvider } from '@/components/Toast'
import { Admin } from '@/pages/Admin'
import { Home } from '@/pages/Home'
import { Orders } from '@/pages/Orders'
import { Profile } from '@/pages/Profile'
import { initTelegram } from '@/lib/telegram'
import { SessionProvider, useSession } from '@/store/session'
import '@/index.css'

initTelegram()

function LoadingScreen() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="space-y-4">
        <div className="mx-auto grid h-16 w-16 animate-pulse place-items-center rounded-[24px] accent-gradient shadow-2xl shadow-blood-700/30">
          <span className="text-2xl">✦</span>
        </div>
        <div>
          <p className="text-[18px] font-semibold tracking-tight">Knyaz Metro</p>
          <p className="mt-1 text-[13px] text-dim">Подключаем магазин…</p>
        </div>
      </div>
    </main>
  )
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 text-center">
      <section className="glass-strong w-full max-w-sm rounded-sheet p-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-blood-400/30 bg-blood-500/15 text-2xl">
          !
        </div>
        <h1 className="mt-4 text-[20px] font-bold">Не удалось открыть магазин</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-dim">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="accent-gradient mt-5 min-h-11 w-full rounded-2xl px-4 text-[14px] font-semibold text-white shadow-xl shadow-blood-700/25"
        >
          Повторить
        </button>
      </section>
    </main>
  )
}

function ProtectedApp() {
  const { loading, error, reload } = useSession()
  if (loading) return <LoadingScreen />
  if (error) return <ErrorScreen message={error} onRetry={reload} />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="orders" element={<Orders />} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function AppProviders({ children }: { children: ReactNode }) {
  return (
    <StrictMode>
      <ToastProvider>
        <SessionProvider>{children}</SessionProvider>
      </ToastProvider>
    </StrictMode>
  )
}

createRoot(document.getElementById('root')!).render(
  <AppProviders>
    <BrowserRouter>
      <ProtectedApp />
    </BrowserRouter>
  </AppProviders>,
)

