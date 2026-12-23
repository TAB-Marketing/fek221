import { ArrowDownRight, ArrowRight, ArrowUpRight, FileSearch, FileWarning, PackageX, Ship, TriangleAlert, Zap, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { affects } from '@/data/regulations'
import { isActive } from '@/data/shipments'
import { DEMO_TODAY } from '@/lib/date'
import { cls, date, num, pct, shortDate } from '@/lib/format'
import { openFindings } from '@/engine/documents'
import { useStartScenario } from '@/demo/DemoBar'
import { inUnit, useStore } from '@/store/store'
import { Badge, Button, Card, Page, Progress, rowProps, ShipBadge, Table, Td, Th } from '@/ui'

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
  const kpis: { label: string; hint: string; value: number; prev: number; to: string; icon: LucideIcon; hue: string }[] = [
    { label: 'Öppna dokumentationsfel', hint: 'Avvikelser i aktiva försändelser', value: open, prev: PREV.errors, to: '/forsandelser?status=avvikelser', icon: FileWarning, hue: 'bg-h5-bg text-h5' },
    { label: 'Saknar varukod', hint: 'Produkter som inte kan deklareras', value: counts.missing, prev: PREV.missing, to: '/produkter?status=Saknar varukod', icon: PackageX, hue: 'bg-h4-bg text-h4' },
    { label: 'Behöver granskas', hint: 'Förslag som väntar på en människa', value: counts.review, prev: PREV.review, to: '/produkter?status=granskas', icon: FileSearch, hue: 'bg-h3-bg text-h3' },
    { label: 'Aktiva försändelser', hint: 'Inte levererade', value: active.length, prev: PREV.active, to: '/forsandelser', icon: Ship, hue: 'bg-h2-bg text-h2' },
  ]
  const share = (counts.Verifierad / counts.total) * 100
  const regs = s.regs.filter((r) => r.live && r.effective >= DEMO_TODAY).sort((a, b) => a.effective.localeCompare(b.effective)).slice(0, 3)
  const outdated = counts.byStatus['Inaktuell varukod']
  const attention: { icon: LucideIcon; tone: string; title: string; sub: string; to: string; n: number }[] = [
    { icon: FileWarning, tone: 'text-err', n: critical.length, title: `${critical.length} försändelser innehåller kritiska dokumentationsfel`, sub: critical.map((x) => x.id).join(', '), to: critical.length === 1 ? `/dokument?forsandelse=${critical[0].id}` : '/forsandelser?status=Kräver åtgärd' },
    { icon: TriangleAlert, tone: 'text-warn', n: outdated, title: `${outdated} produkter har fått ändrade varukoder`, sub: 'Den registrerade koden behöver ersättas', to: '/produkter?status=Inaktuell varukod' },
    { icon: PackageX, tone: 'text-warn', n: counts.noMaterial, title: `${counts.noMaterial} produkter saknar information om material`, sub: 'Material krävs för att föreslå varukod', to: '/produkter?status=saknar-material' },
    { icon: FileSearch, tone: 'text-cobalt-700', n: incomplete.length, title: `${incomplete.length} försändelser väntar på leverantörsdokument`, sub: 'Komplettera före avgång', to: '/forsandelser?status=Väntar på dokument' },
  ].filter((x) => x.n > 0)
  const delta = (v: number, prev: number, lowerIsBetter: boolean | null) => { const d = ((v - prev) / prev) * 100, up = d >= 0, good = lowerIsBetter === null ? null : lowerIsBetter !== up; return <p className={cls('tnum mt-1 flex items-center gap-1 text-xs', good === null ? 'text-ink-3' : good ? 'text-ok' : 'text-err')}>{up ? <ArrowUpRight size={13} aria-label="Ökning" /> : <ArrowDownRight size={13} aria-label="Minskning" />}{pct(Math.abs(d))} <span className="text-ink-3">mot november</span></p> }
  return (
    <Page title="Start" sub={`${date(DEMO_TODAY)}${s.unit === 'Alla' ? '' : `, enhet ${s.unit}`}`} actions={<Button variant="accent" icon={Zap} onClick={() => startScenario(0)}>Starta snabbpresentation</Button>}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
        {kpis.map((k, i) => (
          <Link key={k.label} to={k.to} data-kpi={k.label} className={cls('group flex flex-col rounded-card border border-line bg-surface px-5 py-4 shadow-card transition-colors hover:border-cobalt-600', i === 0 ? 'cp-glow sm:col-span-2 xl:col-span-1' : 'cp-card')}>
            <div className="flex items-start gap-3"><span className="min-w-0 flex-1"><span className="block font-medium">{k.label}</span><span className="block text-[13px] text-ink-3">{k.hint}</span></span><span className={cls('flex size-9 shrink-0 items-center justify-center rounded-lg', k.hue)}><k.icon size={18} aria-hidden /></span></div>
            <p data-kpi-value className={cls('tnum font-display mt-auto pt-3 font-semibold tracking-[-0.02em]', i === 0 ? 'text-[56px] leading-[60px]' : 'text-[34px] leading-10')}>{num(k.value)}</p>
            <div className="flex flex-wrap items-center justify-between gap-x-3">{delta(k.value, k.prev, k.label === 'Aktiva försändelser' ? null : true)}{i === 0 && <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-cobalt-700">Visa försändelserna<ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden /></span>}</div>
          </Link>))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Kräver din uppmärksamhet" className="xl:col-span-2" pad={false}>
          <ul className="border-t border-line-2">
            {attention.map((a) => <li key={a.title} className="border-b border-line-2 last:border-0"><Link to={a.to} className="group flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-canvas focus-visible:outline-offset-[-2px]"><a.icon size={18} className={cls('shrink-0', a.tone)} aria-hidden /><span className="min-w-0 flex-1"><span className="block font-medium">{a.title}</span><span className="tnum block truncate text-[13px] text-ink-3">{a.sub}</span></span><ArrowRight size={16} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link></li>)}
            {!attention.length && <li className="px-5 py-6 text-ink-2">Inget kräver åtgärd just nu.</li>}
          </ul>
        </Card>
        <Card title="Produktregistret" sub="Andel med verifierad varukod" action={<Link to="/produkter" className="inline-flex min-h-6 items-center text-[13px] font-medium text-cobalt-700 hover:underline">Öppna registret</Link>}>
          <p className="tnum text-[32px] leading-10 font-semibold tracking-[-0.02em]">{pct(share)}</p>
          <div className="mt-1 mb-4"><Progress value={share} label="Andel verifierade produkter" /></div>
          <dl className="grid grid-cols-2 gap-4">
            <Link to="/produkter" data-kpi="Registrerade produkter" className="rounded hover:bg-canvas"><dt className="text-[13px] text-ink-3">Registrerade produkter</dt><dd data-kpi-value className="tnum text-[17px] font-semibold">{num(counts.total)}</dd></Link>
            <Link to="/produkter?status=Verifierad" data-kpi="Verifierade klassificeringar" className="rounded hover:bg-canvas"><dt className="text-[13px] text-ink-3">Verifierade klassificeringar</dt><dd data-kpi-value className="tnum text-[17px] font-semibold">{num(counts.Verifierad)}</dd></Link>
          </dl>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Senaste försändelser" className="xl:col-span-2" pad={false} action={<Link to="/forsandelser" className="inline-flex min-h-6 items-center text-[13px] font-medium text-cobalt-700 hover:underline">Visa alla</Link>}>
          <Table><thead><tr><Th>Försändelse</Th><Th>Sträcka</Th><Th>Avgång</Th><Th right>Avvikelser</Th><Th>Status</Th></tr></thead>
            <tbody>{[...active].sort((a, b) => (b.id === 'CP-2026-0847' ? 1 : a.id === 'CP-2026-0847' ? -1 : (b.runs.at(-1)?.at ?? '').localeCompare(a.runs.at(-1)?.at ?? ''))).slice(0, 6).map((x) => <tr key={x.id} {...rowProps(() => nav(`/forsandelser/${x.id}`))}><Td className="font-medium">{x.id}</Td><Td className="whitespace-nowrap">{x.fromPlace} till {x.toPlace}</Td><Td className="tnum whitespace-nowrap">{shortDate(x.etd)}</Td><Td right>{openFindings(x).length || '–'}</Td><Td><ShipBadge s={x.status} /></Td></tr>)}</tbody></Table>
        </Card>
        <Card title="Kommande regeländringar" pad={false} action={<Link to="/regelbevakning" className="inline-flex min-h-6 items-center text-[13px] font-medium text-cobalt-700 hover:underline">Visa alla</Link>}>
          <ul className="border-t border-line-2">{regs.map((r) => <li key={r.id} className="border-b border-line-2 last:border-0"><Link to={`/regelbevakning/${r.id}`} className="block px-5 py-2.5 hover:bg-canvas focus-visible:outline-offset-[-2px]"><span className="flex items-start justify-between gap-3"><span className="font-medium">{r.title}</span><Badge tone={r.simulated ? 'neutral' : 'info'}>{r.simulated ? 'Simulerad' : 'Verklig'}</Badge></span><span className="tnum text-[13px] text-ink-3">Gäller {date(r.effective)} · {r.match.none ? 'ej beräknat' : `${num(s.products.filter((p) => affects(r, p)).length)} produkter`}</span></Link></li>)}</ul>
        </Card>
      </div>
      <p className="mt-5 text-[13px] text-ink-3">Utveckling över tid, feltyper och beräknad tidsbesparing finns under <Link to="/analys" className="font-medium text-cobalt-700 hover:underline">Analys och rapporter</Link>.</p>
    </Page>
  )
}
