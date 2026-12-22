import { ArrowLeft, ArrowRight, Check, LoaderCircle, Play, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ConfirmModal, IconButton, Modal } from '@/ui'
import { cls } from '@/lib/format'
import { useStore } from '@/store/store'
import { SCENARIOS } from './scenarios'

export function DemoPicker() {
  const { demo } = useStore()
  const start = useStartScenario()
  const [reset, setReset] = useState(false)
  const close = () => useStore.setState({ demo: { ...demo, open: false } })
  return (
    <>
      <Modal open={demo.open} onClose={close} title="Starta produktdemo" sub="Fem scenarier. Varje scenario återställs automatiskt när det startas." wide footer={<><Button icon={RotateCcw} onClick={() => setReset(true)}>Återställ demo</Button><Button onClick={close}>Stäng</Button></>}>
        <ol className="divide-y divide-line-2">
          {SCENARIOS.map((x) => (
            <li key={x.id} className="flex items-center gap-4 py-3">
              <span className="tnum flex size-8 shrink-0 items-center justify-center rounded-lg bg-canvas font-semibold text-navy-900 ring-1 ring-line">{x.id}</span>
              <div className="min-w-0 flex-1"><p className="font-medium">{x.title}</p><p className="text-[13px] text-ink-2">{x.text}</p></div>
              <span className="tnum hidden text-[13px] text-ink-3 sm:block">ca {x.seconds} s</span>
              <Button size="sm" variant={x.id === 1 ? 'primary' : 'secondary'} icon={Play} aria-label={`Starta scenario ${x.id}, ${x.title}`} onClick={() => start(x.id)}>Starta</Button>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[13px] text-ink-3">Tips: högerpilen på tangentbordet går till nästa steg. Escape avslutar.</p>
      </Modal>
      <ConfirmModal open={reset} onClose={() => setReset(false)} title="Återställ hela demon?" danger confirm="Återställ demo" text="Produkter, försändelser, dokument, uppgifter, historik och inställningar går tillbaka till ursprungsläget. Egna ändringar försvinner." onConfirm={() => void useStore.getState().reset()} />
    </>
  )
}
export function useStartScenario() {
  const nav = useNavigate()
  return (id: number) => {
    useStore.getState().prepareScenario(id)
    useStore.setState({ toasts: [], demo: { open: false, scenario: id, step: -1, startedAt: Date.now(), busy: false }, assistantOpen: false })
    nav('/')
  }
}
export function DemoBar() {
  const demo = useStore((s) => s.demo)
  const nav = useNavigate()
  const start = useStartScenario()
  const sc = SCENARIOS.find((x) => x.id === demo.scenario)
  const [sec, setSec] = useState(0)
  const patch = (p: Partial<typeof demo>) => useStore.setState({ demo: { ...useStore.getState().demo, ...p } })
  const stop = () => patch({ scenario: null, step: 0, busy: false })
  const next = useCallback(async () => {
    const d = useStore.getState().demo, x = SCENARIOS.find((q) => q.id === d.scenario)
    if (!x || d.busy || document.querySelector('[role="dialog"]')) return
    const i = d.step + 1
    if (i >= x.steps.length) return
    patch({ step: i, busy: true })
    const st = x.steps[i], token = d.startedAt
    if (st.route) { nav(st.route); await new Promise((r) => setTimeout(r, 180)) }
    try { if (useStore.getState().demo.startedAt === token && useStore.getState().demo.scenario === x.id) await st.run?.() } finally { const now = useStore.getState().demo; if (now.scenario === x.id && now.startedAt === token) patch({ busy: false }) }
  }, [nav])
  useEffect(() => {
    if (!sc) return
    setSec(0)
    const t = setInterval(() => setSec(Math.floor((Date.now() - useStore.getState().demo.startedAt) / 1000)), 500)
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName)) return
      if (e.key === 'ArrowRight') { e.preventDefault(); void next() }
      if (!useStore.getState().demo.busy && e.key === 'Escape' && !document.querySelector('[role="dialog"]')) stop()
    }
    window.addEventListener('keydown', key)
    return () => { clearInterval(t); window.removeEventListener('keydown', key) }
  }, [sc, next, demo.startedAt])
  if (!sc) return null
  const last = demo.step >= sc.steps.length - 1
  const cur = demo.step < 0 ? null : sc.steps[demo.step]
  const upcoming = sc.steps[demo.step + 1]
  return (
    <aside aria-label="Presentationsläge" className="shrink-0 max-h-[34dvh] overflow-y-auto bg-navy-900 text-white shadow-pop">
      <div className="flex gap-1 px-4 pt-3" aria-hidden>{sc.steps.map((_, i) => <span key={i} className={cls('h-1 flex-1 rounded-full transition-colors', i < demo.step || (i === demo.step && !demo.busy) ? 'bg-[#7fa2ff]' : i === demo.step ? 'bg-[#7fa2ff]/55' : 'bg-white/15')} />)}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1 basis-72" aria-live="polite">
          <p className="text-xs text-white/65">Scenario {sc.id}: {sc.title}<span className="tnum"> · steg {Math.max(0, demo.step + 1)} av {sc.steps.length} · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span></p>
          <p className="font-medium">{cur ? cur.title : sc.text}</p>
          <p className="text-[13px] text-white/75">{cur ? cur.say : `Först: ${upcoming?.title.toLowerCase()}.`}</p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton disabled={demo.busy} label="Starta om scenariot" icon={RotateCcw} onClick={() => start(sc.id)} className="text-white/80 hover:bg-white/10 hover:text-white" />
          <IconButton disabled={demo.busy} label="Välj scenario" icon={ArrowLeft} onClick={() => patch({ scenario: null, open: true, busy: false })} className="text-white/80 hover:bg-white/10 hover:text-white" />
          {last && !demo.busy ? (
            sc.id < SCENARIOS.length ? <Button variant="accent" onClick={() => start(sc.id + 1)}>Scenario {sc.id + 1}<ArrowRight size={16} aria-hidden /></Button> : <Button variant="accent" icon={Check} onClick={stop}>Klar</Button>
          ) : <Button variant="accent" disabled={demo.busy} onClick={() => void next()}>{demo.busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : null}{demo.busy ? 'Arbetar' : demo.step < 0 ? 'Börja' : 'Nästa'}{!demo.busy && <ArrowRight size={16} aria-hidden />}</Button>}
          <IconButton disabled={demo.busy} label="Avsluta presentationsläget" icon={X} onClick={stop} className="text-white/80 hover:bg-white/10 hover:text-white" />
        </div>
      </div>
    </aside>
  )
}
