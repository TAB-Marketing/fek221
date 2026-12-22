import { ArrowRight, CircleHelp, SendHorizontal, Sparkles, UserRoundCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { generateDays } from '@/data/analytics'
import { answer, suggestions, type Answer, type AssistantContext } from '@/engine/assistant'
import { cls } from '@/lib/format'
import { useStore } from '@/store/store'
import { Badge, IconButton } from '@/ui'

const days = generateDays()
type Msg = { q: string; a?: Answer }
export function Assistant() {
  const open = useStore((s) => s.assistantOpen), demoOn = useStore((s) => s.demo.scenario !== null)
  const loc = useLocation(), nav = useNavigate()
  const [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs])
  useEffect(() => { if (open) input.current?.focus() }, [open])
  const st = useStore.getState()
  const qs = new URLSearchParams(loc.search), parts = decodeURIComponent(loc.pathname).split('/')
  const sid = parts[1] === 'forsandelser' ? parts[2] : parts[1] === 'dokument' ? qs.get('forsandelse') ?? st.review.shipmentId : undefined
  const ctx: AssistantContext = { page: parts[1], product: st.product(qs.get('produkt') ?? (parts[1] === 'klassificering' ? st.classify.productId : undefined)), shipment: sid ? st.shipment(sid) : undefined, regulationId: parts[1] === 'regelbevakning' ? parts[2] : undefined, days }
  const ask = (q: string) => {
    if (!q.trim()) return
    setText(''); setMsgs((m) => [...m, { q }])
    setTimeout(() => setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, a: answer(q, ctx, useStore.getState()) } : x))), 420)
  }
  const about = ctx.product ? `${ctx.product.sku} ${ctx.product.name}` : ctx.shipment ? ctx.shipment.id : ctx.page === 'klassificering' && st.classify.name ? st.classify.name : null
  if (!open) return <button type="button" onClick={() => useStore.setState({ assistantOpen: true })} className={cls('fixed right-5 z-30 flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 sm:pr-4 font-medium shadow-pop transition-[bottom,background-color] hover:bg-canvas', demoOn ? 'bottom-32' : 'bottom-5')}><Sparkles size={16} className="text-cobalt-700" aria-hidden /><span className="max-sm:sr-only">Assistent</span></button>
  return (
    <aside aria-label="AI-assistent" className={cls('fixed right-3 z-[45] flex w-[min(400px,calc(100vw-24px))] animate-rise flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop sm:right-5', demoOn ? 'bottom-32 h-[min(520px,calc(100dvh-160px))]' : 'bottom-5 h-[min(600px,calc(100dvh-90px))]')}>
      <header className="flex items-start justify-between border-b border-line px-4 py-3"><div className="min-w-0"><p className="flex items-center gap-2 font-semibold"><Sparkles size={16} className="text-cobalt-700" aria-hidden />Assistent<Badge>Demoläge</Badge></p><p className="truncate text-[13px] text-ink-3">{about ? `Aktuellt: ${about}` : 'Svarar med data från appen'}</p></div><IconButton label="Stäng assistenten" icon={X} onClick={() => useStore.setState({ assistantOpen: false })} /></header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scroll-thin" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-navy-900 px-3 py-2 text-white">{m.q}</p>
            {!m.a ? <p className="text-[13px] text-ink-3">Letar i underlaget</p> : (
              <div className="max-w-[94%] animate-rise space-y-2">
                <p>{m.a.text}</p>
                {m.a.list && <ul className="space-y-1 text-[13px] text-ink-2">{m.a.list.map((x) => <li key={x} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-ink-3" />{x}</li>)}</ul>}
                {m.a.links?.map((l) => <button key={l.to + l.label} type="button" onClick={() => nav(l.to)} className="flex min-h-7 items-center gap-1 text-left text-[13px] font-medium text-cobalt-700 hover:underline">{l.label}<ArrowRight size={13} className="shrink-0" aria-hidden /></button>)}
                {m.a.flag && <Badge tone="warn" icon={m.a.flag === 'info' ? CircleHelp : UserRoundCheck}>{m.a.flag === 'info' ? 'Kräver mer information' : 'Bör bedömas av specialist'}</Badge>}
              </div>)}
          </div>
        ))}
        <div className="space-y-1.5">{!msgs.length && <p className="text-[13px] text-ink-3">Prova en fråga</p>}{(!msgs.length || msgs[msgs.length - 1].a) && suggestions(ctx).slice(0, msgs.length ? 2 : 6).map((s) => <button key={s} type="button" onClick={() => ask(s)} className="block w-full rounded-lg border border-line px-3 py-2 text-left text-[13px] text-ink-2 transition-colors hover:border-cobalt-200 hover:bg-cobalt-50 hover:text-ink">{s}</button>)}</div>
        <div ref={end} />
      </div>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); ask(text) }}><input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label="Skriv en fråga" placeholder="Skriv en fråga" className="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 focus:border-cobalt-600 focus:outline-none" /><button type="submit" aria-label="Skicka frågan" disabled={!text.trim()} className="flex size-9 items-center justify-center rounded-lg bg-primary text-on-primary disabled:opacity-40"><SendHorizontal size={16} aria-hidden /></button></form>
    </aside>
  )
}
