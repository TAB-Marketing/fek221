import { ArrowDownRight, ArrowRight, ArrowUpRight, FileSearch, FileWarning, PackageX, Play, RefreshCw, ScanSearch, Ship, TriangleAlert, Zap, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ERROR_TYPES, generateDays, savedHours, TIME_MODEL } from '@/data/analytics'
import { affects } from '@/data/regulations'
import { isActive } from '@/data/shipments'
import { DEMO_TODAY } from '@/lib/date'
import { cls, date, monthLabel, num, pct, relative, shortDate } from '@/lib/format'
import { openFindings } from '@/engine/documents'
import { useStartScenario } from '@/demo/DemoBar'
import { inUnit, useStore } from '@/store/store'
import { Badge, Button, Card, Page, Progress, rowProps, ShipBadge, Table, Td, Th } from '@/ui'
import { ChartCard } from '@/ui/charts'

const DAYS = generateDays()
/** Värden för november, simulerade. Används bara för jämförelsen i korten. */
const PREV = { total: 12_214, verified: 11_530, review: 452, missing: 203, active: 261, errors: 31 }

export function Dashboard() {
  const s = useStore(), nav = useNavigate(), startScenario = useStartScenario()
  const { counts } = s
  const ships = useMemo(() => s.shipments.filter((x) => inUnit(x, s.unit)), [s.shipments, s.unit])
  const active = ships.filter(isActive)
  const open = active.reduce((a, x) => a + openFindings(x).length, 0)
  const critical = active.filter((x) => openFindings(x).some((f) => f.severity === 'Kritiskt fel'))
  const incomplete = active.filter((x) => x.status === 'Väntar på dokument')
  const kpis: { label: string; value: number; prev: number; to: string; good: 'up' | 'down' | null }[] = [
    { label: 'Registrerade produkter', value: counts.total, prev: PREV.total, to: '/produkter', good: null }, { label: 'Verifierade klassificeringar', value: counts.Verifierad, prev: PREV.verified, to: '/produkter?status=Verifierad', good: 'up' },
    { label: 'Behöver granskas', value: counts.review, prev: PREV.review, to: '/produkter?status=granskas', good: 'down' }, { label: 'Saknar varukod', value: counts.missing, prev: PREV.missing, to: '/produkter?status=Saknar varukod', good: 'down' },
    { label: 'Aktiva försändelser', value: active.length, prev: PREV.active, to: '/forsandelser', good: null }, { label: 'Öppna dokumentationsfel', value: open, prev: PREV.errors, to: '/forsandelser?status=avvikelser', good: 'down' },
  ]
  const months = useMemo(() => {
    const m = new Map<string, { m: string; docs: number; errors: number; hours: number }>()
    for (const d of DAYS) { const k = d.date.slice(0, 7), x = m.get(k) ?? { m: monthLabel(k), docs: 0, errors: 0, hours: 0 }; x.docs += d.docs; x.errors += d.errors; x.hours += savedHours(d); m.set(k, x) }
    const out = [...m.values()].slice(-12), last = out[out.length - 1]
    last.docs += s.live.docs; last.errors += s.live.errors; last.hours += savedHours(s.live)
    return out.map((x) => ({ ...x, hours: Math.round(x.hours) }))
  }, [s.live])
  const month = months[months.length - 1]
  const share = (counts.Verifierad / counts.total) * 100
  const regs = s.regs.filter((r) => r.live && r.effective >= DEMO_TODAY).sort((a, b) => a.effective.localeCompare(b.effective)).slice(0, 4)
  const outdated = counts.byStatus['Inaktuell varukod']
  const attention: { icon: LucideIcon; tone: string; title: string; sub: string; to: string; n: number }[] = [
    { icon: FileWarning, tone: 'text-err', n: critical.length, title: `${critical.length} försändelser innehåller kritiska dokumentationsfel`, sub: critical.map((x) => x.id).join(', '), to: critical.length === 1 ? `/dokument?forsandelse=${critical[0].id}` : '/forsandelser?status=Kräver åtgärd' },
    { icon: TriangleAlert, tone: 'text-warn', n: outdated, title: `${outdated} produkter har fått ändrade varukoder`, sub: 'Den registrerade koden behöver ersättas', to: '/produkter?status=Inaktuell varukod' },
    { icon: PackageX, tone: 'text-warn', n: counts.noMaterial, title: `${counts.noMaterial} produkter saknar information om material`, sub: 'Material krävs för att föreslå varukod', to: '/produkter?status=saknar-material' },
    { icon: FileSearch, tone: 'text-cobalt-700', n: incomplete.length, title: `${incomplete.length} försändelser väntar på leverantörsdokument`, sub: 'Komplettera före avgång', to: '/forsandelser?status=Väntar på dokument' },
  ].filter((x) => x.n > 0)
  return (
    <Page title="Dashboard" sub={`${date(DEMO_TODAY)}${s.unit === 'Alla' ? '' : `, enhet ${s.unit}`}`} actions={<><Button icon={Play} onClick={() => useStore.setState({ demo: { ...s.demo, open: true } })}>Starta produktdemo</Button><Button variant="accent" icon={Zap} onClick={() => startScenario(0)}>Starta snabbpresentation</Button></>}>
      <div className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-surface shadow-card md:grid-cols-3 2xl:grid-cols-6">
        {kpis.map((k) => {
          const d = ((k.value - k.prev) / k.prev) * 100, up = d >= 0, good = k.good === null ? null : (k.good === 'up') === up
          return (
            <Link key={k.label} to={k.to} data-kpi={k.label} className="-mr-px -mb-px border-r border-b border-line px-5 py-4 transition-colors hover:bg-canvas focus-visible:outline-offset-[-2px]">
              <p className="text-[13px] text-ink-2">{k.label}</p><p className="tnum mt-1 text-[26px] leading-8 font-semibold tracking-[-0.02em]">{num(k.value)}</p>
              <p className={cls('tnum mt-0.5 flex items-center gap-1 text-xs', good === null ? 'text-ink-3' : good ? 'text-ok' : 'text-err')}>{up ? <ArrowUpRight size={13} aria-label="Ökning" /> : <ArrowDownRight size={13} aria-label="Minskning" />}{pct(Math.abs(d))} <span className="hidden text-ink-3 sm:inline">mot november</span></p>
            </Link>)
        })}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Kräver din uppmärksamhet" className="xl:col-span-2" pad={false}>
          <ul className="border-t border-line-2">
            {attention.map((a) => <li key={a.title} className="border-b border-line-2 last:border-0"><Link to={a.to} className="group flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-canvas focus-visible:outline-offset-[-2px]"><a.icon size={18} className={cls('shrink-0', a.tone)} aria-hidden /><span className="min-w-0 flex-1"><span className="block font-medium">{a.title}</span><span className="tnum block truncate text-[13px] text-ink-3">{a.sub}</span></span><ArrowRight size={16} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link></li>)}
            {!attention.length && <li className="px-5 py-6 text-ink-2">Inget kräver åtgärd just nu.</li>}
          </ul>
        </Card>
        <Card title="Snabbåtgärder" pad={false}>
          <ul className="border-t border-line-2 py-1.5">
            {([['Klassificera en produkt', ScanSearch, () => { s.resetClassify(); nav('/klassificering') }], ['Granska transportdokument', FileSearch, () => nav('/dokument')], ['Skapa försändelse', Ship, () => nav('/forsandelser/ny')], ['Analysera hela produktregistret', RefreshCw, () => { nav('/produkter'); void s.scan() }]] as [string, LucideIcon, () => void][]).map(([l, I, f]) => <li key={l}><button type="button" onClick={f} className="group flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-canvas focus-visible:outline-offset-[-2px]"><I size={17} className="text-cobalt-700" aria-hidden /><span className="flex-1 font-medium">{l}</span><ArrowRight size={15} className="text-ink-3" aria-hidden /></button></li>)}
          </ul>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="Granskade dokument" sub={`${num(month.docs)} hittills i december`} data={months} x="m" kind="area" series={[{ key: 'docs', label: 'Dokument' }]} />
        <ChartCard title="Identifierade fel per månad" sub={`${num(month.errors)} hittills i december`} data={months} x="m" kind="bar" series={[{ key: 'errors', label: 'Fel' }]} />
        <ChartCard title="Vad felen gäller" sub="Andel av alla fel, 12 månader" data={ERROR_TYPES.map((e) => ({ t: e.key, v: Math.round(e.share * 100) }))} x="t" kind="hbar" unit="%" target="Feltyp" series={[{ key: 'v', label: 'Andel' }]} onPick={() => nav('/analys?flik=diagnostisk')} />
        <ChartCard title="Beräknad tidsbesparing" sub={`Illustrativt antagande: ${TIME_MODEL.before} min per försändelse i dag, ${TIME_MODEL.after} min med ClearPort`} data={months} x="m" kind="area" unit="h" series={[{ key: 'hours', label: 'Timmar' }]} className="xl:col-span-2" />
        <Card title="Verifierade produkter" sub="Andel av registret">
          <p className="tnum text-[32px] leading-10 font-semibold tracking-[-0.02em]">{pct(share)}</p>
          <div className="mt-1 mb-4"><Progress value={share} label="Andel verifierade produkter" /></div>
          <ul className="space-y-1">{(Object.entries(counts.byStatus) as [keyof typeof counts.byStatus, number][]).filter(([k]) => k !== 'Verifierad').map(([k, n]) => <li key={k}><Link to={`/produkter?status=${encodeURIComponent(k)}`} className="flex justify-between rounded px-1.5 py-1 text-[13px] hover:bg-canvas"><span className="text-ink-2">{k}</span><span className="tnum font-medium">{num(n)}</span></Link></li>)}</ul>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Senaste försändelser" className="xl:col-span-2" pad={false} action={<Link to="/forsandelser" className="text-[13px] font-medium text-cobalt-700 hover:underline">Visa alla</Link>}>
          <Table><thead><tr><Th>Försändelse</Th><Th>Sträcka</Th><Th>Avgång</Th><Th right>Avvikelser</Th><Th>Status</Th></tr></thead>
            <tbody>{[...active].sort((a, b) => (b.id === 'CP-2026-0847' ? 1 : a.id === 'CP-2026-0847' ? -1 : (b.runs.at(-1)?.at ?? '').localeCompare(a.runs.at(-1)?.at ?? ''))).slice(0, 6).map((x) => <tr key={x.id} {...rowProps(() => nav(`/forsandelser/${x.id}`))}><Td className="font-medium">{x.id}</Td><Td className="whitespace-nowrap">{x.fromPlace} till {x.toPlace}</Td><Td className="tnum whitespace-nowrap">{shortDate(x.etd)}</Td><Td right>{openFindings(x).length || '–'}</Td><Td><ShipBadge s={x.status} /></Td></tr>)}</tbody></Table>
        </Card>
        <Card title="Kommande regeländringar" pad={false} action={<Link to="/regelbevakning" className="text-[13px] font-medium text-cobalt-700 hover:underline">Visa alla</Link>}>
          <ul className="border-t border-line-2">{regs.map((r) => <li key={r.id} className="border-b border-line-2 last:border-0"><Link to={`/regelbevakning/${r.id}`} className="block px-5 py-2.5 hover:bg-canvas focus-visible:outline-offset-[-2px]"><span className="flex items-start justify-between gap-3"><span className="font-medium">{r.title}</span><Badge tone={r.simulated ? 'neutral' : 'info'}>{r.simulated ? 'Simulerad' : 'Verklig'}</Badge></span><span className="tnum text-[13px] text-ink-3">Gäller {date(r.effective)} · {r.match.none ? 'ej beräknat' : `${num(s.products.filter((p) => affects(r, p)).length)} produkter`}</span></Link></li>)}</ul>
        </Card>
        <Card title="Senaste aktivitet" className="xl:col-span-3" pad={false} action={<Link to="/historik" className="text-[13px] font-medium text-cobalt-700 hover:underline">Öppna historiken</Link>}>
          <ul className="grid grid-cols-[minmax(0,1fr)] border-t border-line-2 md:grid-cols-2">{s.audit.slice(0, 6).map((a) => <li key={a.id} className="flex gap-3 border-b border-line-2 px-5 py-2.5"><div className="min-w-0 flex-1"><p className="truncate"><span className="font-medium">{a.action}</span>{' '}{a.link ? <Link to={a.link} className="text-cobalt-700 hover:underline">{a.object}</Link> : a.object}</p><p className="truncate text-[13px] text-ink-3">{a.user} · {relative(a.at)}{a.after ? ` · ${a.after}` : ''}</p></div></li>)}</ul>
        </Card>
      </div>
    </Page>
  )
}
