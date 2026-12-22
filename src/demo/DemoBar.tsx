import { ArrowLeft, ArrowRight, Check, ListVideo, LoaderCircle, Pause, Play, RotateCcw, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ConfirmModal, IconButton, Modal } from '@/ui'
import { cls } from '@/lib/format'
import { useStore } from '@/store/store'
import { ALL_SCENARIOS, QUICK, SCENARIOS, type Scenario } from './scenarios'

export function DemoPicker() {
  const { demo } = useStore()
  const start = useStartScenario()
  const [reset, setReset] = useState(false)
  const close = () => useStore.setState({ demo: { ...demo, open: false } })
  return (
    <>
      <Modal open={demo.open} onClose={close} title="Starta produktdemo" sub="En snabbpresentation och fem scenarier. Varje del återställs automatiskt när den startas." wide footer={<><Button icon={RotateCcw} onClick={() => setReset(true)}>Återställ demo</Button><Button onClick={close}>Stäng</Button></>}>
        <div className="mb-3 flex flex-wrap items-center gap-4 rounded-lg border border-cobalt-600/25 bg-cobalt-50 px-4 py-3"><Zap size={18} className="shrink-0 text-cobalt-700" aria-hidden /><div className="min-w-0 flex-1 basis-60"><p className="font-medium">{QUICK.title}</p><p className="text-[13px] text-ink-2">{QUICK.text} Cirka {QUICK.seconds} sekunder.</p></div><Button size="sm" variant="accent" icon={Play} onClick={() => start(QUICK.id)}>Starta snabbpresentation</Button></div>
        <ol className="divide-y divide-line-2">
          {SCENARIOS.map((x) => (
            <li key={x.id} className="flex items-center gap-4 py-3">
              <span className="tnum flex size-8 shrink-0 items-center justify-center rounded-lg bg-canvas font-semibold text-ink ring-1 ring-line">{x.id}</span>
              <div className="min-w-0 flex-1"><p className="font-medium">{x.title}</p><p className="text-[13px] text-ink-2">{x.text}</p></div>
              <span className="tnum hidden text-[13px] text-ink-3 sm:block">ca {x.seconds} s</span>
              <Button size="sm" variant={x.id === 1 ? 'primary' : 'secondary'} icon={Play} aria-label={`Starta scenario ${x.id}, ${x.title}`} onClick={() => start(x.id)}>Starta</Button>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[13px] text-ink-3">Piltangenterna byter steg, P pausar och Escape avslutar.</p>
      </Modal>
      <ConfirmModal open={reset} onClose={() => setReset(false)} title="Återställ hela demon?" danger confirm="Återställ demo" text="Produkter, försändelser, dokument, uppgifter, historik och inställningar går tillbaka till ursprungsläget. Egna ändringar försvinner." onConfirm={() => void useStore.getState().reset()} />
    </>
  )
}
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const here = () => decodeURIComponent(location.hash.replace(/^#/, '')) || '/'
const dialogOpen = () => !!document.querySelector('[role="dialog"]')
export function useStartScenario() {
  const nav = useNavigate()
  return (id: number) => {
    const st = useStore.getState()
    if (st.demo.scenario !== id) st.leaveScenario(st.demo.scenario)
    st.prepareScenario(id)
    useStore.setState({ toasts: [], demo: { open: false, scenario: id, step: -1, startedAt: Date.now(), busy: false, max: -1, routes: {}, pausedAt: null }, assistantOpen: false })
    nav('/')
  }
}
export function DemoBar() {
  const demo = useStore((s) => s.demo)
  const nav = useNavigate()
  const start = useStartScenario()
  const sc = ALL_SCENARIOS.find((x) => x.id === demo.scenario)
  const [sec, setSec] = useState(0)
  const patch = (p: Partial<typeof demo>) => useStore.setState({ demo: { ...useStore.getState().demo, ...p } })
  const paused = !!demo.pausedAt
  const stop = useCallback(() => { const st = useStore.getState(); if (st.demo.busy) return; st.leaveScenario(st.demo.scenario); useStore.setState({ toasts: [], demo: { open: false, scenario: null, step: 0, startedAt: 0, busy: false } }) }, [])
  /** Visar ett steg som redan är kört. Ingenting körs om, så data ligger kvar orörd. */
  const revisit = useCallback((x: Scenario, i: number) => {
    const d = useStore.getState().demo, to = d.routes?.[i] ?? x.steps[i].route
    useStore.setState({ toasts: [] }); patch({ step: i })
    if (to && to !== here()) nav(to)
    setTimeout(() => x.steps[i].show?.(), to && to !== here() ? 200 : 0)
  }, [nav])
  const next = useCallback(async () => {
    const d = useStore.getState().demo, x = ALL_SCENARIOS.find((q) => q.id === d.scenario)
    if (!x || d.busy || d.pausedAt || dialogOpen()) return
    const i = d.step + 1
    if (i >= x.steps.length) return
    if (i <= (d.max ?? -1)) return revisit(x, i)
    useStore.setState({ toasts: [] }); patch({ step: i, busy: true })
    const st = x.steps[i], token = d.startedAt
    const same = () => { const now = useStore.getState().demo; return now.scenario === x.id && now.startedAt === token }
    if (st.route && st.route !== here()) { nav(st.route); await new Promise((r) => setTimeout(r, 180)) }
    try { if (same()) await st.run?.() } finally { if (same()) { const now = useStore.getState().demo; patch({ busy: false, max: Math.max(now.max ?? -1, i), routes: { ...now.routes, [i]: here() } }) } }
  }, [nav, revisit])
  const back = useCallback(() => {
    const d = useStore.getState().demo, x = ALL_SCENARIOS.find((q) => q.id === d.scenario)
    if (!x || d.busy || d.pausedAt || dialogOpen() || d.step <= 0) return
    revisit(x, d.step - 1)
  }, [revisit])
  const pause = useCallback(() => {
    const d = useStore.getState().demo
    if (d.busy || d.scenario === null) return
    patch(d.pausedAt ? { pausedAt: null, startedAt: d.startedAt + (Date.now() - d.pausedAt) } : { pausedAt: Date.now() })
  }, [])
  useEffect(() => {
    if (!sc) return
    const tick = () => { const d = useStore.getState().demo; setSec(Math.max(0, Math.floor(((d.pausedAt ?? Date.now()) - d.startedAt) / 1000))) }
    tick()
    const t = setInterval(tick, 500)
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowRight') { e.preventDefault(); void next() }
      if (e.key === 'ArrowLeft') { e.preventDefault(); back() }
      if (e.key.toLowerCase() === 'p' && !dialogOpen()) { e.preventDefault(); pause() }
      if (e.key === 'Escape' && !dialogOpen()) stop()
    }
    window.addEventListener('keydown', key)
    return () => { clearInterval(t); window.removeEventListener('keydown', key) }
  }, [sc, next, back, pause, stop, demo.startedAt, demo.pausedAt])
  if (!sc) return null
  const quick = sc.id === 0
  const last = demo.step >= sc.steps.length - 1
  const cur = demo.step < 0 ? null : sc.steps[demo.step]
  const upcoming = sc.steps[demo.step + 1]
  const ghost = 'text-white/80 hover:bg-white/10 hover:text-white'
  return (
    <aside aria-label="Presentationsläge" data-testid="demobar" className="cp-bar max-h-[38dvh] shrink-0 overflow-y-auto bg-navy-900 text-white shadow-pop">
      <div className="flex gap-1 px-4 pt-3" aria-hidden>{sc.steps.map((_, i) => <span key={i} className={cls('h-1 flex-1 rounded-full transition-colors', i < demo.step || (i === demo.step && !demo.busy) ? 'bg-accent-soft' : i === demo.step ? 'bg-accent-soft/55' : i <= (demo.max ?? -1) ? 'bg-white/35' : 'bg-white/15')} />)}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1 basis-72" aria-live="polite">
          <p className="text-xs text-white/65">{quick ? sc.title : `Scenario ${sc.id}: ${sc.title}`}<span className="tnum"> · steg {Math.max(0, demo.step + 1)} av {sc.steps.length} · {fmt(sec)} av cirka {fmt(sc.seconds)}</span>{paused && <span className="ml-2 rounded bg-white/15 px-1.5 py-0.5 font-medium text-white">Pausad</span>}</p>
          <p className="font-medium">{cur ? cur.title : sc.text}</p>
          <p className="text-[13px] text-white/75">{cur ? cur.say : `Först: ${upcoming?.title.toLowerCase()}. Piltangenterna byter steg, P pausar och Escape avslutar.`}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton disabled={demo.busy || paused || demo.step <= 0} label="Föregående steg" icon={ArrowLeft} onClick={back} className={ghost} />
          <IconButton disabled={demo.busy} label={paused ? 'Fortsätt presentationen' : 'Pausa presentationen'} icon={paused ? Play : Pause} onClick={pause} className={ghost} />
          <IconButton disabled={demo.busy} label={quick ? 'Starta om presentationen' : 'Starta om scenariot'} icon={RotateCcw} onClick={() => start(sc.id)} className={ghost} />
          {!quick && <IconButton disabled={demo.busy} label="Välj scenario" icon={ListVideo} onClick={() => { const st = useStore.getState(); st.leaveScenario(st.demo.scenario); useStore.setState({ toasts: [], demo: { open: true, scenario: null, step: 0, startedAt: 0, busy: false } }) }} className={ghost} />}
          {last && !demo.busy ? (
            !quick && sc.id < SCENARIOS.length ? <Button variant="accent" disabled={paused} onClick={() => start(sc.id + 1)}>Scenario {sc.id + 1}<ArrowRight size={16} aria-hidden /></Button> : <Button variant="accent" icon={Check} onClick={stop}>Klar</Button>
          ) : <Button variant="accent" disabled={demo.busy || paused} onClick={() => void next()}>{demo.busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : null}{demo.busy ? 'Arbetar' : demo.step < 0 ? 'Börja' : 'Nästa'}{!demo.busy && <ArrowRight size={16} aria-hidden />}</Button>}
          <IconButton disabled={demo.busy} label="Avsluta presentationsläget" icon={X} onClick={stop} className={ghost} />
        </div>
      </div>
    </aside>
  )
}
