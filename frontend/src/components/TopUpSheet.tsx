import { AnimatePresence, motion } from "framer-motion"
import { useCallback, useEffect, useRef, useState } from "react"
import { Pressable } from "@/components/Pressable"
import { Sheet } from "@/components/Sheet"
import { useToast } from "@/components/Toast"
import { Emoji } from "@/lib/emoji"
import { api, ApiError, type PaymentMethod } from "@/lib/api"
import { haptic, openExternal, openInvoice } from "@/lib/telegram"
import { moneyExact } from "@/lib/format"

interface Props { open: boolean; onClose(): void; onPaid(): void }
const PRESETS = [300, 500, 1000, 2500, 5000]

export function TopUpSheet({ open, onClose, onPaid }: Props) {
  const toast = useToast()
  const [amount, setAmount] = useState("500")
  const [method, setMethod] = useState<PaymentMethod>("stars")
  const [phase, setPhase] = useState<"choose" | "waiting" | "done">("choose")
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (timer.current !== null) window.clearInterval(timer.current)
    timer.current = null
  }, [])

  useEffect(() => {
    if (!open) {
      stop()
      setPhase("choose")
      setBusy(false)
    }
  }, [open, stop])
  useEffect(() => stop, [stop])

  const value = Number(amount.replace(",", "."))
  const valid = Number.isFinite(value) && value >= 100 && value <= 1_000_000

  const watch = useCallback((id: number) => {
    stop()
    let ticks = 0
    timer.current = window.setInterval(async () => {
      ticks += 1
      try {
        const item = await api.topupStatus(id)
        if (item.status === "paid") {
          stop()
          setPhase("done")
          haptic.success()
          onPaid()
        }
      } catch {
        // повторим проверку на следующем тике
      }
      if (ticks >= 60) stop()
    }, 3000)
  }, [onPaid, stop])

  async function submit() {
    if (!valid || busy) return
    setBusy(true)
    try {
      const invoice = await api.createTopUp({ amount_rub: Number(value.toFixed(2)), method })
      if (!invoice.invoice_url) throw new ApiError(502, "Платёжная ссылка не получена")
      setPhase("waiting")
      watch(invoice.id)
      if (invoice.open_with === "telegram-invoice") {
        const status = await openInvoice(invoice.invoice_url)
        if (status === "cancelled") { setPhase("choose"); stop() }
        if (status === "failed") { setPhase("choose"); stop(); toast.error("Платёж не прошёл") }
      } else {
        openExternal(invoice.invoice_url)
      }
    } catch (error) {
      setPhase("choose")
      stop()
      toast.error(error instanceof ApiError ? error.message : "Не удалось создать пополнение")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose}
      title={phase === "done" ? "Баланс пополнен" : "Пополнение баланса"}
      subtitle={phase === "choose" ? "Выберите сумму и удобный способ оплаты." : undefined}
    >
      <AnimatePresence mode="wait" initial={false}>
        {phase === "choose" && (
          <motion.div key="choose" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((preset) => (
                <Pressable key={preset} onClick={() => setAmount(String(preset))}
                  className={`rounded-2xl border px-3 py-3 text-center text-[13px] font-semibold ${Number(amount) === preset ? "border-blood-300/70 bg-blood-500/20 text-white" : "glass border-hair text-dim"}`}>
                  {moneyExact(preset)}
                </Pressable>
              ))}
            </div>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium text-dim">Своя сумма, ₽</span>
              <span className="glass flex items-center gap-2 rounded-2xl px-4 py-3">
                <input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9.,]/g, ""))}
                  inputMode="decimal" className="w-full bg-transparent text-[18px] font-semibold outline-none" placeholder="500" />
                <span className="text-dim">₽</span>
              </span>
              <span className="mt-1 block text-[11px] text-faint">Минимум 100 ₽</span>
            </label>
            <div className="space-y-2">
              <MethodButton active={method === "stars"} onClick={() => setMethod("stars")} icon="star" title="Telegram Stars" note="Оплата внутри Telegram" />
              <MethodButton active={method === "crypto"} onClick={() => setMethod("crypto")} icon="wallet" title="CryptoBot" note="USDT, TON и другие активы" />
            </div>
            <Pressable onClick={submit} disabled={!valid || busy}
              className="accent-gradient flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-white shadow-xl shadow-blood-700/30">
              {busy ? <motion.span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white" animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} /> : <Emoji role="wallet" size={18} />}
              {busy ? "Создаём счёт…" : "Пополнить баланс"}
            </Pressable>
          </motion.div>
        )}
        {phase === "waiting" && (
          <motion.div key="waiting" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-card flex flex-col items-center gap-3 p-6 text-center">
            <Emoji role="wallet" size={42} />
            <p className="text-[15px] font-semibold">Ожидаем подтверждение</p>
            <p className="text-[12px] leading-relaxed text-dim">После оплаты баланс обновится автоматически.</p>
            <Pressable onClick={onClose} className="rounded-2xl border border-hair px-4 py-2 text-[13px] font-medium text-dim">Закрыть</Pressable>
          </motion.div>
        )}
        {phase === "done" && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass rounded-card flex flex-col items-center gap-3 p-6 text-center">
            <Emoji role="check" size={54} loop={false} />
            <p className="text-[17px] font-bold">Средства зачислены</p>
            <p className="text-[12.5px] leading-relaxed text-dim">Баланс обновлён. Его можно использовать для будущих покупок.</p>
            <Pressable onClick={onClose} className="accent-gradient mt-1 w-full rounded-2xl py-3 text-[14.5px] font-semibold text-white">Готово</Pressable>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  )
}

function MethodButton({ active, onClick, icon, title, note }: { active: boolean; onClick(): void; icon: "star" | "wallet"; title: string; note: string }) {
  return (
    <Pressable onClick={onClick} className={`glass flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ${active ? "border-blood-300/60 bg-blood-500/10" : ""}`}>
      <span className="grid h-10 w-10 place-items-center rounded-xl border border-hair bg-black/20"><Emoji role={icon} size={22} /></span>
      <span className="flex-1"><span className="block text-[14px] font-semibold">{title}</span><span className="mt-0.5 block text-[11px] text-faint">{note}</span></span>
      <span className={`h-4 w-4 rounded-full border ${active ? "border-blood-200 bg-blood-400 shadow-[inset_0_0_0_3px_rgba(0,0,0,.35)]" : "border-hair-strong"}`} />
    </Pressable>
  )
}
