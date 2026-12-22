import { Bell, Building2, ChartNoAxesCombined, ChevronDown, CircleHelp, ClipboardCheck, ClipboardList, FileSearch, FlaskConical, History, LayoutDashboard, Menu as MenuIcon, Package, PackagePlus, Plug, Plus, RotateCcw, ScanSearch, Scale, Search, Settings, Ship, type LucideIcon, X , Sun, Moon , Ellipsis } from 'lucide-react'
import { setTheme, useTheme } from '@/lib/theme'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { isActive } from '@/data/shipments'
import { cls, date, num, relative } from '@/lib/format'
import { DEMO_TODAY } from '@/lib/date'
import { useStore } from '@/store/store'
import { Badge, Button, ConfirmModal, IconButton, Menu, MenuItem } from '@/ui'
import { Logo } from '@/ui/Logo'
import { Thumb } from '@/ui/product'
import { Assistant } from './Assistant'
import { DemoBar, DemoPicker } from '@/demo/DemoBar'
import { TaskModal } from '@/pages/Tasks'

type Item = { to: string; label: string; icon: LucideIcon; count?: number }
function useNav(): { head: string; items: Item[] }[] {
  const tasks = useStore((s) => s.tasks.filter((t) => t.status !== 'Löst').length), regs = useStore((s) => s.regs.filter((r) => r.live && r.status === 'Ny').length)
  const act = useStore((s) => s.shipments.filter((x) => x.status === 'Kräver åtgärd').length)
  return [
    { head: '', items: [{ to: '/', label: 'Start', icon: LayoutDashboard }, { to: '/klassificering', label: 'Klassificering', icon: ScanSearch }, { to: '/dokument', label: 'Dokument', icon: FileSearch }, { to: '/forsandelser', label: 'Försändelser', icon: Ship, count: act }] },
    { head: 'Mer', items: [{ to: '/uppgifter', label: 'Uppgifter', icon: ClipboardList, count: tasks }, { to: '/produkter', label: 'Produktregister', icon: Package }, { to: '/regelbevakning', label: 'Regelbevakning', icon: Scale, count: regs }, { to: '/analys', label: 'Analys och rapporter', icon: ChartNoAxesCombined }, { to: '/historik', label: 'Granskningshistorik', icon: History }, { to: '/integrationer', label: 'Integrationer', icon: Plug }, { to: '/installningar', label: 'Inställningar', icon: Settings }] },
  ]
}
function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [main, more] = useNav(), path = useLocation().pathname
  const inMore = more.items.some((i) => path === i.to || path.startsWith(`${i.to}/`)), waiting = more.items.reduce((a, i) => a + (i.count ?? 0), 0)
  const [open, setOpen] = useState(inMore)
  useEffect(() => { if (inMore) setOpen(true) }, [inMore])
  const user = useStore((s) => s.settings.users.find((u) => u.id === s.userId)!), company = useStore((s) => s.settings.company.name)
  const link = (i: Item) => (
    <NavLink key={i.to} to={i.to} end={i.to === '/'} onClick={onNavigate} className={({ isActive: a }) => cls('flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors focus-visible:outline-white', a ? 'bg-nav-active font-medium text-on-nav-active' : 'text-white/72 hover:bg-white/7 hover:text-white')}>
      <i.icon size={17} strokeWidth={1.8} aria-hidden /><span className="flex-1">{i.label}</span>{!!i.count && <span className="tnum rounded bg-white/12 px-1.5 text-xs">{i.count}</span>}
    </NavLink>
  )
  return (
    <div className="cp-side flex h-full flex-col bg-navy-900 text-white">
      <div className="flex h-14 shrink-0 items-center px-5"><Logo onDark /></div>
      <nav aria-label="Huvudmeny" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scroll-thin">
        <div className="mt-2 space-y-0.5">{main.items.map(link)}</div>
        <div className="mt-4 border-t border-white/10 pt-3">
          <button type="button" aria-expanded={open} aria-controls="meny-mer" onClick={() => setOpen(!open)} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-white/72 transition-colors hover:bg-white/7 hover:text-white focus-visible:outline-white"><Ellipsis size={17} strokeWidth={1.8} aria-hidden /><span className="flex-1 text-left">Mer</span>{!open && waiting > 0 && <span className="tnum rounded bg-white/12 px-1.5 text-xs">{waiting}</span>}<ChevronDown size={15} className={cls('transition-transform', open && 'rotate-180')} aria-hidden /></button>
          {open && <div id="meny-mer" className="mt-0.5 space-y-0.5">{more.items.map(link)}</div>}
        </div>
      </nav>
      <div className="border-t border-white/10 p-3">
        {link({ to: '/hjalp', label: 'Hjälpcenter', icon: CircleHelp })}
        <NavLink to="/installningar?flik=foretag" onClick={onNavigate} className="mt-1 flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-white/7"><Avatar initials={user.initials} dark /><span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[13px] font-medium">{user.name}</span><span className="block truncate text-xs text-white/60">{company}</span></span></NavLink>
      </div>
    </div>
  )
}
export const Avatar = ({ initials, dark, size = 30 }: { initials: string; dark?: boolean; size?: number }) => <span aria-hidden style={{ width: size, height: size }} className={cls('inline-flex shrink-0 items-center justify-center rounded-full text-[11px] font-semibold', dark ? 'bg-white/15 text-white' : 'bg-cobalt-100 text-cobalt-700')}>{initials}</span>

function GlobalSearch() {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [cur, setCur] = useState(0)
  const dq = useDeferredValue(q), nav = useNavigate(), ref = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null)
  const { products, shipments, regs } = useStore()
  const pages = useNav().flatMap((g) => g.items)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus() } }
    const o = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('keydown', k); document.addEventListener('mousedown', o)
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('mousedown', o) }
  }, [])
  const hits = useMemo(() => {
    const t = dq.trim().toLowerCase()
    if (t.length < 2) return []
    const out: { key: string; label: string; sub: string; to: string; icon: ReactNode }[] = []
    const icon = (I: LucideIcon) => <span className="flex size-8 items-center justify-center rounded-md border border-line bg-canvas text-ink-3"><I size={15} aria-hidden /></span>
    for (const s of shipments) { if (out.length > 4) break; if (s.id.toLowerCase().includes(t)) out.push({ key: s.id, label: s.id, sub: `${s.fromPlace} till ${s.toPlace} · ${s.status}`, to: `/forsandelser/${s.id}`, icon: icon(Ship) }) }
    const digits = t.replace(/\s/g, ''); let n = 0
    for (const p of products) { if (n >= 5) break; if (p.sku.toLowerCase().includes(t) || p.name.toLowerCase().includes(t) || (digits.length > 3 && /^\d+$/.test(digits) && p.code?.startsWith(digits))) { n++; out.push({ key: p.id, label: p.name, sub: `${p.sku} · ${p.status}`, to: `/produkter?produkt=${p.id}`, icon: <Thumb p={p} size={32} /> }) } }
    for (const r of regs) if (r.live && r.title.toLowerCase().includes(t)) out.push({ key: r.id, label: r.title, sub: `Regeländring · ${r.id}`, to: `/regelbevakning/${r.id}`, icon: icon(Scale) })
    for (const p of pages) if (p.label.toLowerCase().includes(t)) out.push({ key: p.to, label: p.label, sub: 'Sida', to: p.to, icon: icon(p.icon) })
    return out.slice(0, 11)
  }, [dq, products, shipments, regs])
  const go = (to: string) => { nav(to); setOpen(false); setQ(''); ref.current?.blur() }
  return (
    <div ref={box} className="relative min-w-0 flex-1 sm:max-w-md">
      <Search size={16} className="absolute top-2.5 left-3 text-ink-3" aria-hidden />
      <input ref={ref} role="combobox" aria-expanded={open && q.length > 1} aria-controls="sokresultat" aria-label="Sök i ClearPort" value={q} placeholder="Sök produkt, försändelse eller varukod" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setCur(0) }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setCur(Math.min(hits.length - 1, cur + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setCur(Math.max(0, cur - 1)) } if (e.key === 'Enter' && hits[cur]) go(hits[cur].to); if (e.key === 'Escape') { setOpen(false); ref.current?.blur() } }}
        className="h-9 w-full rounded-lg border border-line bg-canvas pr-14 pl-9 transition-colors placeholder:text-ink-3 focus:border-cobalt-600 focus:bg-surface focus:outline-none" />
      <kbd className="pointer-events-none absolute top-2 right-2 hidden rounded border border-line bg-surface px-1.5 font-sans text-[11px] text-ink-3 sm:block">Ctrl K</kbd>
      {open && dq.trim().length > 1 && <div id="sokresultat" role="listbox" className="absolute top-full z-40 mt-1.5 w-full min-w-[320px] animate-rise rounded-xl border border-line bg-surface p-1.5 shadow-pop">{hits.length ? hits.map((h, i) => <button key={h.key} role="option" aria-selected={i === cur} type="button" onMouseMove={() => i !== cur && setCur(i)} onClick={() => go(h.to)} className={cls('flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left', i === cur && 'bg-canvas')}>{h.icon}<span className="min-w-0"><span className="block truncate font-medium">{h.label}</span><span className="tnum block truncate text-xs text-ink-3">{h.sub}</span></span></button>) : <p className="px-3 py-4 text-[13px] text-ink-2">Inga träffar på "{dq}". Prova ett artikelnummer eller ett försändelse-ID.</p>}</div>}
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const [mobile, setMobile] = useState(false), [task, setTask] = useState(false), [reset, setReset] = useState(false)
  const s = useStore(), nav = useNavigate(), loc = useLocation()
  const user = s.settings.users.find((u) => u.id === s.userId)!, unread = s.notifications.filter((n) => !n.read).length
  const main = useRef<HTMLElement>(null)
  const key = loc.pathname
  useEffect(() => { main.current?.scrollTo(0, 0) }, [key])
  const theme = useTheme()
  const openPicker = () => useStore.setState({ demo: { ...s.demo, open: true } })
  return (
    <div className="relative flex h-dvh overflow-clip">
      <a href="#innehall" onClick={(e) => { e.preventDefault(); main.current?.focus() }} className="sr-only z-[70] rounded-lg bg-primary px-3 py-2 text-on-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Hoppa till innehållet</a>
      <div className="cp-rail hidden w-[236px] shrink-0 lg:block"><Sidebar /></div>
      {mobile && <div className="fixed inset-0 z-50 bg-navy-950/50 lg:hidden" onClick={() => setMobile(false)}><div className="relative h-full w-[260px]" onClick={(e) => e.stopPropagation()}><Sidebar onNavigate={() => setMobile(false)} /><IconButton label="Stäng menyn" icon={X} onClick={() => setMobile(false)} className="absolute top-3 right-3 text-white hover:bg-white/10 hover:text-white" /></div></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="cp-top flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:px-5">
          <IconButton label="Öppna menyn" icon={MenuIcon} className="lg:hidden" onClick={() => setMobile(true)} />
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Menu width="w-72" trigger={({ toggle, open }) => <button type="button" aria-expanded={open} onClick={toggle} className="hidden h-8 items-center gap-1.5 rounded-lg border border-warn/25 bg-warn-bg px-2.5 text-[13px] font-medium text-warn md:flex"><FlaskConical size={14} aria-hidden />Demoläge</button>}>
              {(close) => <div className="space-y-3 p-2.5 text-[13px]"><p>All data är fiktiv. Tullsatser är indikativa och inget skickas till myndigheter eller andra tjänster.</p><p className="text-ink-3">Demons datum är {date(DEMO_TODAY)}. Ändringar sparas bara i den här webbläsaren.</p><div className="flex gap-2"><Button size="sm" variant="primary" onClick={() => { close(); openPicker() }}>Starta produktdemo</Button><Button size="sm" icon={RotateCcw} onClick={() => { close(); setReset(true) }}>Återställ demo</Button></div></div>}
            </Menu>
            <Menu width="w-72" trigger={({ toggle, open }) => <button type="button" aria-expanded={open} onClick={toggle} className="hidden h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-2 hover:bg-line-2 xl:flex"><Building2 size={15} aria-hidden />{s.settings.company.name}{s.unit !== 'Alla' && `, ${s.unit}`}<ChevronDown size={14} aria-hidden /></button>}>
              {(close) => <><p className="px-2.5 py-1.5 text-xs text-ink-3">Visa försändelser för</p>{(['Alla', 'Göteborg', 'Stockholm'] as const).map((u) => <MenuItem key={u} active={s.unit === u} onClick={() => { s.setUnit(u); close() }}>{u === 'Alla' ? 'Hela Nordic Trade AB' : `Enhet ${u}`}<span className="tnum block text-xs text-ink-3">{num(s.shipments.filter((x) => isActive(x) && (u === 'Alla' || x.unit === u)).length)} aktiva försändelser</span></MenuItem>)}</>}
            </Menu>
            <Menu trigger={({ toggle, open }) => <Button size="sm" variant="primary" icon={Plus} aria-expanded={open} aria-label="Skapa nytt" onClick={toggle}><span className="hidden sm:inline">Skapa nytt</span></Button>}>
              {(close) => { const go = (to: string) => { close(); nav(to) }; return <><MenuItem icon={ScanSearch} onClick={() => { s.resetClassify(); go('/klassificering') }}>Klassificering</MenuItem><MenuItem icon={PackagePlus} onClick={() => go('/produkter?ny=1')}>Produkt</MenuItem><MenuItem icon={Ship} onClick={() => go('/forsandelser/ny')}>Försändelse</MenuItem><MenuItem icon={FileSearch} onClick={() => go('/dokument?forsandelse=EGEN')}>Dokumentkontroll</MenuItem><MenuItem icon={ClipboardCheck} onClick={() => { close(); setTask(true) }}>Uppgift</MenuItem></> }}
            </Menu>
            <IconButton label={theme === 'mork' ? 'Byt till ljust utseende' : 'Byt till mörkt utseende'} icon={theme === 'mork' ? Sun : Moon} onClick={() => setTheme(theme === 'mork' ? 'ljus' : 'mork')} />
            <Menu width="w-[min(360px,calc(100vw-24px))]" trigger={({ toggle, open }) => <button type="button" aria-label={`Notifikationer, ${unread} olästa`} aria-expanded={open} onClick={toggle} className="relative flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-line-2"><Bell size={17} aria-hidden />{unread > 0 && <span className="tnum absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-err px-1 text-[10px] font-semibold text-on-status">{unread}</span>}</button>}>
              {(close) => <><div className="flex items-center justify-between px-2.5 py-1.5"><p className="font-semibold">Notifikationer</p>{unread > 0 && <button type="button" className="text-[13px] font-medium text-cobalt-700 hover:underline" onClick={() => s.readNotifications()}>Markera alla som lästa</button>}</div><div className="max-h-[60dvh] overflow-y-auto scroll-thin">{s.notifications.slice(0, 20).map((n) => <button key={n.id} type="button" onClick={() => { s.readNotifications(n.id); close(); nav(n.to) }} className="flex w-full gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-canvas"><span className={cls('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-cobalt-600')} /><span className="min-w-0"><span className={cls('block', !n.read && 'font-medium')}>{n.title}</span><span className="block text-[13px] text-ink-2">{n.body}</span><span className="text-xs text-ink-3">{n.kind} · {relative(n.at)}</span></span></button>)}</div></>}
            </Menu>
            <Menu width="w-72" trigger={({ toggle, open }) => <button type="button" aria-label={`Användare: ${user.name}`} aria-expanded={open} onClick={toggle} className="rounded-full"><Avatar initials={user.initials} /></button>}>
              {(close) => <><div className="px-2.5 py-2"><p className="font-medium">{user.name}</p><p className="text-[13px] text-ink-3">{user.role}</p></div><p className="border-t border-line-2 px-2.5 pt-2 pb-1 text-xs text-ink-3">Byt användare för att visa behörigheter</p>{s.settings.users.filter((u) => u.active).map((u) => <MenuItem key={u.id} active={u.id === s.userId} onClick={() => { s.setUser(u.id); close() }}>{u.name}<span className="block text-xs text-ink-3">{u.role}</span></MenuItem>)}<div className="mt-1 border-t border-line-2 pt-1"><MenuItem icon={Settings} onClick={() => { close(); nav('/installningar') }}>Inställningar</MenuItem><MenuItem icon={RotateCcw} onClick={() => { close(); setReset(true) }}>Återställ demo</MenuItem></div></>}
            </Menu>
          </div>
        </header>
        <main id="innehall" ref={main} tabIndex={-1} className={cls('relative min-h-0 flex-1 overflow-y-auto scroll-thin', s.demo.scenario !== null ? 'pb-4' : 'pb-16')}>{children}</main>
        <DemoBar />
      </div>
      {s.demo.scenario === null && <Assistant key={`${loc.pathname.split('/')[1]}`} />}
      <DemoPicker />
      {task && <TaskModal onClose={() => setTask(false)} />}
      <ConfirmModal open={reset} onClose={() => setReset(false)} title="Återställ hela demon?" danger confirm="Återställ demo" text="Produkter, försändelser, dokument, uppgifter, historik och inställningar går tillbaka till ursprungsläget. Egna ändringar försvinner." onConfirm={() => { void s.reset(); nav('/') }} />
      <div aria-live="polite" className="pointer-events-none fixed top-16 right-4 z-[70] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2">{s.toasts.map((t) => <div key={t.id} className="pointer-events-auto flex animate-rise items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 shadow-pop"><Badge tone={t.kind === 'ok' ? 'ok' : t.kind === 'fel' ? 'err' : 'info'}>{t.kind === 'ok' ? 'Klart' : t.kind === 'fel' ? 'Stopp' : 'Info'}</Badge><p className="min-w-0 flex-1">{t.text}</p><button type="button" aria-label="Stäng meddelandet" onClick={() => s.dismiss(t.id)} className="text-ink-3 hover:text-ink"><X size={15} aria-hidden /></button></div>)}</div>
    </div>
  )
}
