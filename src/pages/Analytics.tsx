import { ArrowRight, Download, FileDown, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { COUNTRY_ERRORS, type Day, ERROR_TYPES, generateDays, savedHours, SUPPLIER_ERRORS, TIME_MODEL } from '@/data/analytics'
import { country } from '@/data/nomenclature'
import { party } from '@/data/parties'
import { affects } from '@/data/regulations'
import { isActive, riskFactors, riskLevel, riskScore } from '@/data/shipments'
import { openFindings } from '@/engine/documents'
import { roi, ROI_DEFAULT, ROI_PRESETS, type RoiInput } from '@/engine/roi'
import { addDays, daysBetween, DEMO_TODAY } from '@/lib/date'
import { download, toCsv } from '@/lib/files'
import { cls, date, money, monthLabel, num, num1, parseNumber, pct, shortDate } from '@/lib/format'
import { reportPdf } from '@/lib/pdf'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Field, Input, Notice, Page, RiskBadge, Segmented, Table, Tabs, Td, Th } from '@/ui'
import { ChartCard } from '@/ui/charts'

const BASE = generateDays()
type Tab = 'deskriptiv' | 'diagnostisk' | 'prediktiv' | 'preskriptiv' | 'roi'
type Range = '7' | '30' | '90' | '365' | 'eget'
const sum = (d: Day[]) => d.reduce((a, x) => ({ docs: a.docs + x.docs, errors: a.errors + x.errors, classifications: a.classifications + x.classifications, shipments: a.shipments + x.shipments }), { docs: 0, errors: 0, classifications: 0, shipments: 0 })

export function Analytics() {
  const s = useStore(), [qs, setQs] = useSearchParams()
  const tab = (['diagnostisk', 'prediktiv', 'preskriptiv', 'roi'].includes(qs.get('flik') ?? '') ? qs.get('flik') : 'deskriptiv') as Tab
  const [range, setRange] = useState<Range>('30'), [from, setFrom] = useState(addDays(DEMO_TODAY, -60)), [to, setTo] = useState(DEMO_TODAY)
  const days = useMemo(() => BASE.map((d, i) => (i === BASE.length - 1 ? { ...d, docs: d.docs + s.live.docs, errors: d.errors + s.live.errors, classifications: d.classifications + s.live.classifications, shipments: d.shipments + s.live.shipments } : d)), [s.live])
  const [a, b] = range === 'eget' ? [from, to] : [addDays(DEMO_TODAY, 1 - Number(range)), DEMO_TODAY]
  const bad = a > b, period = days.filter((d) => d.date >= a && d.date <= b), len = daysBetween(a, b) + 1
  const before = days.filter((d) => d.date >= addDays(a, -len) && d.date < a), prev = before.length === len ? sum(before) : null
  const label = `${date(a)} till ${date(b)}`
  const exportPdf = async () => {
    const t = sum(period), r = roi(s.roi)
    download('clearport-rapport.pdf', await reportPdf('Analysrapport', `Nordic Trade AB · ${label} · simulerade demodata`, [
      { h: 'Period', rows: [['Granskade dokument', num(t.docs)], ['Upptäckta avvikelser', num(t.errors)], ['Avvikelser per 100 dokument', num1(t.docs ? (t.errors / t.docs) * 100 : 0)], ['Klassificeringar', num(t.classifications)], ['Uppskattad sparad tid, timmar', num(savedHours(t))]] },
      { h: 'Leverantörer med högst andel avvikelser', rows: SUPPLIER_ERRORS.map((x) => [party(x.id).name, pct(x.rate)]) },
      { h: 'Nyttokalkyl', rows: [['Tidsbesparing per månad', money(r.admin)], ['Undvikna felkostnader per månad', money(r.errors)], ['Licenskostnad per månad', money(s.roi.fee)], ['Netto per år', money(r.year)], ['ROI första året', r.roiFirst === null ? '-' : pct(r.roiFirst, 0)]] },
    ])); s.toast('Rapporten är exporterad som PDF.')
  }
  return (
    <Page title="Analys och rapporter" sub="All historik är simulerad. Dina egna händelser i demon läggs till i dagens siffror." actions={<><Button icon={Download} onClick={() => { download('clearport-statistik.csv', toCsv(['Datum', 'Dokument', 'Avvikelser', 'Klassificeringar', 'Försändelser'], period.map((d) => [d.date, d.docs, d.errors, d.classifications, d.shipments])), 'text/csv;charset=utf-8'); s.toast('Statistiken är exporterad.') }}>Exportera CSV</Button><Button icon={FileDown} onClick={() => void exportPdf()}>Exportera rapport</Button></>}>
      <Tabs label="Analysnivå" value={tab} onChange={(t) => setQs({ flik: t }, { replace: true })} tabs={[{ id: 'deskriptiv', label: 'Vad har hänt' }, { id: 'diagnostisk', label: 'Varför hände det' }, { id: 'prediktiv', label: 'Vad kan hända' }, { id: 'preskriptiv', label: 'Vad bör vi göra' }, { id: 'roi', label: 'ROI-kalkylator' }]} />
      {(tab === 'deskriptiv' || tab === 'diagnostisk') && <div className="mb-5 flex flex-wrap items-end gap-3"><Segmented label="Tidsperiod" value={range} onChange={setRange} options={[{ id: '7', label: '7 dagar' }, { id: '30', label: '30 dagar' }, { id: '90', label: '90 dagar' }, { id: '365', label: '12 månader' }, { id: 'eget', label: 'Eget intervall' }]} />{range === 'eget' && <><Field label="Från">{(id) => <Input id={id} type="date" value={from} min={BASE[0].date} max={DEMO_TODAY} onChange={(e) => e.target.value && setFrom(e.target.value)} />}</Field><Field label="Till">{(id) => <Input id={id} type="date" value={to} min={BASE[0].date} max={DEMO_TODAY} onChange={(e) => e.target.value && setTo(e.target.value)} />}</Field></>}<p className="pb-1 text-[13px] text-ink-3">{label}</p></div>}
      {bad && tab !== 'roi' ? <Notice tone="warn">Startdatumet ligger efter slutdatumet.</Notice> : tab === 'deskriptiv' ? <Descriptive days={period} prev={prev} /> : tab === 'diagnostisk' ? <Diagnostic days={period} /> : tab === 'prediktiv' ? <Predictive days={days} /> : tab === 'preskriptiv' ? <Prescriptive /> : <Roi />}
    </Page>
  )
}
function Stats({ items }: { items: { k: string; v: string; d?: string; tone?: string }[] }) {
  return <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line shadow-card lg:grid-cols-4">{items.map((x) => <div key={x.k} className="bg-surface px-5 py-4"><dt className="text-[13px] text-ink-2">{x.k}</dt><dd className="tnum mt-1 text-2xl leading-8 font-semibold">{x.v}</dd>{x.d && <dd className={cls('text-xs', x.tone ?? 'text-ink-3')}>{x.d}</dd>}</div>)}</dl>
}
function buckets(days: Day[]) {
  const by = days.length > 120 ? (d: Day) => d.date.slice(0, 7) : days.length > 31 ? (d: Day) => { const w = Math.floor(daysBetween(days[0].date, d.date) / 7); return addDays(days[0].date, w * 7) } : (d: Day) => d.date
  const m = new Map<string, Day[]>()
  for (const d of days) m.set(by(d), [...(m.get(by(d)) ?? []), d])
  return [...m.entries()].map(([k, d]) => { const wide = days.length <= 31 ? sum(BASE.filter((x) => x.date <= k && x.date > addDays(k, -7))) : sum(d); const t = sum(d); return { x: k.length === 7 ? monthLabel(k) : shortDate(k), ...t, rate: wide.docs ? (wide.errors / wide.docs) * 100 : 0, hours: Math.round(savedHours(t)) } })
}
function Descriptive({ days, prev }: { days: Day[]; prev: ReturnType<typeof sum> | null }) {
  const t = sum(days), data = buckets(days), rate = t.docs ? (t.errors / t.docs) * 100 : 0, prate = prev?.docs ? (prev.errors / prev.docs) * 100 : null
  const d = (n: number, p?: number) => (p ? `${n >= p ? '+' : '−'}${pct(Math.abs(((n - p) / p) * 100))} mot föregående period` : 'Ingen jämförelseperiod')
  return <>
    <Stats items={[{ k: 'Granskade dokument', v: num(t.docs), d: d(t.docs, prev?.docs) }, { k: 'Avvikelser per 100 dokument', v: num1(rate), d: prate === null ? 'Ingen jämförelseperiod' : `${num1(prate)} föregående period`, tone: prate !== null && rate < prate ? 'text-ok' : undefined }, { k: 'Klassificeringar', v: num(t.classifications), d: d(t.classifications, prev?.classifications) }, { k: 'Uppskattad sparad tid', v: `${num(savedHours(t))} tim`, d: `${TIME_MODEL.before - TIME_MODEL.after} min per försändelse, antagande` }]} />
    <div className="grid gap-5 xl:grid-cols-2"><ChartCard title="Granskade dokument och avvikelser" kind="line" data={data} x="x" series={[{ key: 'docs', label: 'Dokument' }, { key: 'errors', label: 'Avvikelser' }]} /><ChartCard title="Avvikelser per 100 dokument" sub={days.length <= 31 ? 'Rullande sju dagar' : undefined} kind="line" data={data} x="x" series={[{ key: 'rate', label: 'Avvikelser per 100' }]} fmt={num1} /><ChartCard title="Klassificeringar" kind="bar" data={data} x="x" series={[{ key: 'classifications', label: 'Klassificeringar' }]} /><ChartCard title="Uppskattad sparad tid" sub="Antagen tid per moment, inte uppmätt" kind="bar" data={data} x="x" series={[{ key: 'hours', label: 'Timmar' }]} unit="tim" /></div></>
}
function Diagnostic({ days }: { days: Day[] }) {
  const nav = useNavigate(), t = sum(days)
  const sup = SUPPLIER_ERRORS.map((x) => ({ x: party(x.id).name, rate: x.rate, id: x.id, extra: (x.volume * x.rate) / 100 })), total = sup.reduce((a, x) => a + x.extra, 0), top = [...sup].sort((a, b) => b.extra - a.extra).slice(0, 2)
  return <>
    <Card className="mb-5" title="Vad siffrorna pekar på"><p className="max-w-[80ch]">{top[0].x} och {top[1].x} står för {num(((top[0].extra + top[1].extra) / total) * 100)} % av avvikelserna bland de åtta redovisade leverantörerna. Vikt och varubeskrivning är de vanligaste feltyperna och tillsammans hälften av alla avvikelser. Båda går att förebygga med en tydligare instruktion till leverantören.</p><p className="mt-1.5 text-[13px] text-ink-3">Sambandet är beskrivande. Leverantörer med svårare varor kan ha fler avvikelser utan att arbeta sämre.</p></Card>
    <div className="grid gap-5 xl:grid-cols-2"><ChartCard title="Avvikelser per feltyp" sub={`${num(t.errors)} avvikelser i perioden`} kind="hbar" target="Feltyp" data={ERROR_TYPES.map((x) => ({ x: x.key, n: Math.round(x.share * t.errors) }))} x="x" series={[{ key: 'n', label: 'Avvikelser' }]} /><ChartCard title="Avvikelser per avsändarland" sub="Andel av granskade dokument, 12 månader. Välj en stapel för att se produkterna." kind="hbar" target="Land" unit="%" fmt={num1} data={COUNTRY_ERRORS.map((x) => ({ x: country(x.id), rate: x.rate, id: x.id }))} x="x" series={[{ key: 'rate', label: 'Andel' }]} onPick={(d) => nav(`/produkter?land=${d.id}`)} height={250} />
      <ChartCard className="xl:col-span-2" title="Avvikelser per leverantör" sub="Andel av granskade dokument, 12 månader" kind="hbar" target="Leverantör" unit="%" fmt={num1} data={sup.map(({ x, rate }) => ({ x, rate }))} x="x" series={[{ key: 'rate', label: 'Andel' }]} height={290} /></div></>
}
function Predictive({ days }: { days: Day[] }) {
  const s = useStore()
  const risky = s.shipments.filter((x) => isActive(x) && x.status !== 'Under transport').map((x) => ({ x, n: riskScore(x) })).sort((a, b) => b.n - a.n).slice(0, 8)
  const weeks = Array.from({ length: 12 }, (_, i) => { const w = days.slice(days.length - (12 - i) * 7, days.length - (11 - i) * 7), t = sum(w); return { x: shortDate(w[0].date), y: (t.errors / t.docs) * 100 } })
  const n = weeks.length, mx = (n - 1) / 2, my = weeks.reduce((a, w) => a + w.y, 0) / n, k = weeks.reduce((a, w, i) => a + (i - mx) * (w.y - my), 0) / weeks.reduce((a, _, i) => a + (i - mx) ** 2, 0)
  const next = Math.max(0, my + k * (n + 3 - mx))
  const upcoming = s.regs.filter((r) => r.live && r.effective > DEMO_TODAY).map((r) => ({ r, n: s.products.filter((p) => affects(r, p)).length })).filter((x) => x.n).sort((a, b) => a.r.effective.localeCompare(b.r.effective))
  return <>
    <Notice className="mb-5" title="Så är prognoserna gjorda">Riskpoängen är en öppen regelmodell och felandelen är en rak trendlinje över tolv veckor. Ingen modell är tränad på verkliga utfall.</Notice>
    <div className="grid gap-5 xl:grid-cols-2"><Card pad={false} title="Försändelser med högst simulerad risk" className="xl:row-span-2"><Table><thead><tr><Th>Försändelse</Th><Th right>Poäng</Th><Th>Risk</Th><Th>Främsta orsak</Th></tr></thead><tbody>{risky.map(({ x, n: p }) => <tr key={x.id}><Td><Link to={`/forsandelser/${x.id}`} className="tnum font-medium whitespace-nowrap hover:underline">{x.id}</Link></Td><Td right>{p}</Td><Td><RiskBadge r={riskLevel(x)} /></Td><Td className="text-ink-2">{[...riskFactors(x)].sort((a, b) => b.points - a.points)[0].label}</Td></tr>)}</tbody></Table></Card>
      <ChartCard title="Avvikelser per 100 dokument, tolv veckor" sub={`Om trenden håller i sig blir andelen omkring ${num1(next)} om fyra veckor.`} kind="line" data={weeks} x="x" series={[{ key: 'y', label: 'Avvikelser per 100' }]} fmt={num1} height={190} />
      <Card title="Kommande regeländringar som berör er" pad={false}><ul className="divide-y divide-line-2">{upcoming.map(({ r, n: c }) => <li key={r.id}><Link to={`/regelbevakning/${r.id}`} className="flex justify-between gap-4 px-5 py-2.5 hover:bg-canvas"><span><span className="block font-medium">{r.title}</span><span className="text-[13px] text-ink-3">Gäller {date(r.effective)}{r.simulated ? ', simulerad' : ''}</span></span><span className="tnum shrink-0">{num(c)} produkter</span></Link></li>)}</ul></Card></div></>
}
function Prescriptive() {
  const s = useStore(), crit = s.shipments.filter((x) => isActive(x) && openFindings(x).some((f) => f.severity === 'Kritiskt fel')), out = s.counts.byStatus['Inaktuell varukod'], ready = s.products.filter((p) => p.status !== 'Verifierad' && p.suggested && p.material && p.origin).length, docs = s.shipments.filter((x) => x.status === 'Väntar på dokument').length
  const value = crit.reduce((a, x) => a + x.value, 0)
  const items = [
    { on: crit.length > 0, p: 'Hög', t: `Åtgärda kritiska fel i ${crit.length} försändelser`, why: `Varor för ${money(value)} kan bli stående. Tidigast planerad avgång är ${date(crit.map((x) => x.etd).sort()[0])}.`, to: '/forsandelser?status=Kräver åtgärd', cta: 'Visa försändelserna' },
    { on: out > 0, p: 'Hög', t: `Ersätt upphörda koder på ${out} produkter`, why: 'Ett upphört nummer går inte att använda i en deklaration. Förslag finns redan i registret.', to: '/produkter?status=Inaktuell varukod', cta: 'Granska förslagen' },
    { on: docs > 0, p: 'Hög', t: `Begär in dokument till ${docs} försändelser`, why: 'Saknade handlingar är den vanligaste orsaken till medelhög risk i demon.', to: '/forsandelser?status=Väntar på dokument', cta: 'Visa försändelserna' },
    { on: true, p: 'Normal', t: 'Ge Shenzhen-leverantören en dokumentmall', why: `${party(SUPPLIER_ERRORS[0].id).name} har avvikelser i ${pct(SUPPLIER_ERRORS[0].rate)} av dokumenten. Halveras andelen undviks omkring ${num((SUPPLIER_ERRORS[0].volume * SUPPLIER_ERRORS[0].rate) / 200)} avvikelser per år.`, to: '/analys?flik=diagnostisk', cta: 'Se underlaget' },
    { on: ready > 0, p: 'Normal', t: `Godkänn ${num(ready)} färdiga förslag`, why: 'De har material, ursprung och föreslagen kod. De behöver bara en granskning.', to: '/produkter?status=avvikelser', cta: 'Öppna registret' },
    { on: s.counts.noMaterial > 0, p: 'Normal', t: `Komplettera material på ${s.counts.noMaterial} produkter`, why: 'Utan material går det inte att föreslå någon kod.', to: '/produkter?status=saknar-material', cta: 'Visa produkterna' },
  ].filter((x) => x.on).map((x) => ({ ...x, t: x.t.replace('Shenzhen-leverantören', party(SUPPLIER_ERRORS[0].id).name) }))
  return <Card title="Rekommenderade åtgärder" sub="Räknas om när läget i demon ändras" pad={false}><ol className="divide-y divide-line-2 border-t border-line">{items.map((x, i) => <li key={x.t} className="flex flex-wrap items-center gap-4 px-5 py-4"><span className="tnum w-5 text-ink-3">{i + 1}</span><div className="min-w-0 flex-1 basis-72"><p className="flex flex-wrap items-center gap-2 font-medium">{x.t}<Badge tone={x.p === 'Hög' ? 'err' : 'info'}>{x.p}</Badge></p><p className="mt-0.5 text-ink-2">{x.why}</p></div><Link to={x.to} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 font-medium hover:bg-canvas">{x.cta}<ArrowRight size={15} aria-hidden /></Link></li>)}</ol></Card>
}

const ROI_FIELDS: { k: keyof RoiInput; label: string; unit: string; min: number; max: number; step: number; group: string; hint?: string }[] = [
  { k: 'shipments', label: 'Försändelser per månad', unit: 'st', min: 1, max: 1000, step: 1, group: 'Volym och tid' }, { k: 'minutes', label: 'Kontrolltid i dag', unit: 'min', min: 1, max: 600, step: 1, group: 'Volym och tid', hint: 'Minuter per försändelse före ClearPort' }, { k: 'hourly', label: 'Personalkostnad per timme', unit: 'kr', min: 100, max: 1500, step: 10, group: 'Volym och tid' },
  { k: 'minutesAfter', label: 'Kontrolltid med ClearPort', unit: 'min', min: 0, max: 600, step: 1, group: 'Volym och tid', hint: 'Antagande. Behöver mätas i en pilot.' }, { k: 'errorRate', label: 'Andel försändelser med fel', unit: '%', min: 0, max: 50, step: 1, group: 'Dokumentfel, ingår inte i grundfallet' }, { k: 'errorCost', label: 'Extern kostnad per fel', unit: 'kr', min: 0, max: 50_000, step: 100, group: 'Dokumentfel, ingår inte i grundfallet', hint: 'Lagring, ombud och avgifter. Räkna inte in egen arbetstid.' }, { k: 'errorReduction', label: 'Minskad andel fel', unit: '%', min: 0, max: 90, step: 1, group: 'Dokumentfel, ingår inte i grundfallet' }, { k: 'fee', label: 'ClearPort per månad', unit: 'kr', min: 0, max: 200_000, step: 1, group: 'Kostnad' }, { k: 'setup', label: 'Införande, engångskostnad', unit: 'kr', min: 0, max: 2_000_000, step: 5000, group: 'Kostnad' },
]
function Roi() {
  const i = useStore((s) => s.roi), set = useStore((s) => s.setRoi), r = roi(i)
  const preset = ROI_PRESETS.find((p) => Object.entries(p.patch).every(([k, v]) => i[k as keyof RoiInput] === v))?.id ?? 'eget'
  const months = Array.from({ length: 13 }, (_, m) => ({ x: String(m), v: Math.round(r.net * m - i.setup) }))
  return (
    <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
      <Card title="Antaganden" sub="Illustrativa antaganden för planen Business. Kontrolltiden går från 15 till 5 minuter. Inga undvikna dokumentfel och ingen införandekostnad ingår i grundfallet." action={<Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => set(ROI_DEFAULT)}>Återställ</Button>}>
        <Segmented label="Fall" value={preset} onChange={(id) => { const p = ROI_PRESETS.find((x) => x.id === id); if (p) set(p.patch) }} options={[...ROI_PRESETS.map((p) => ({ id: p.id, label: p.label })), ...(preset === 'eget' ? [{ id: 'eget', label: 'Eget' }] : [])]} />
        {['Volym och tid', 'Kostnad', 'Dokumentfel, ingår inte i grundfallet'].map((g) => <fieldset key={g} className="mt-5"><legend className="mb-2 font-semibold">{g}</legend><div className="space-y-3.5">{ROI_FIELDS.filter((f) => f.group === g).map((f) => <RoiField key={f.k} f={f} v={i[f.k]} on={(v) => set({ [f.k]: v })} />)}</div></fieldset>)}
      </Card>
      <div className="min-w-0 space-y-5">
        <section className="overflow-hidden rounded-card border border-line bg-line shadow-card" aria-live="polite"><div className="cp-glow bg-surface px-5 py-5"><p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">Beräknat nettovärde per år, efter licens<Badge tone="neutral">Illustrativt antagande</Badge></p><p className={cls('tnum font-display mt-1 text-[40px] leading-12 font-semibold', r.year < 0 && 'text-err')} data-testid="roi-netto">{money(r.year)}</p><p className="mt-1 text-ink-2"><span className="tnum font-medium text-ink" data-testid="roi-manad">{money(r.net)}</span> per månad. {r.net > 0 && !i.setup ? 'Ingen införandekostnad är inräknad.' : r.net > 0 ? `Införandet är betalt efter ${num1(r.payback!)} månader.` : 'Med de här antagandena betalar sig lösningen inte.'}</p></div>
          <dl className="mt-px grid grid-cols-2 gap-px lg:grid-cols-4">{([['Frigjord tid per månad', `${num1(r.hours)} tim`], r.errors > 0 ? ['Undvikna fel per månad', num1(r.errorsAvoided)] : ['Sparad tid per försändelse', `${num1(r.saved)} min`], i.setup > 0 ? ['ROI första året', r.roiFirst === null ? '–' : pct(r.roiFirst, 0)] : ['Licens per år', money(i.fee * 12)], [i.setup > 0 ? 'ROI därefter, per år' : 'ROI per år', r.roi === null ? '–' : pct(r.roi, 0)]] as const).map(([k, v]) => <div key={k} className="bg-surface px-5 py-3.5"><dt className="text-[13px] text-ink-2">{k}</dt><dd className="tnum mt-0.5 text-xl font-semibold">{v}</dd></div>)}</dl></section>
        <Card title="Så räknas det" sub="Per månad"><Table className="[&_td]:h-auto [&_td]:py-2.5"><tbody>{([['Tid', `${num(i.shipments)} × (${num(i.minutes)} − ${num(i.minutesAfter)}) min ÷ 60 × ${num(i.hourly)} kr per timme`, r.admin], ['Fel', r.errors > 0 ? `${num(i.shipments)} × ${num(i.errorRate)} % × ${num(i.errorReduction)} % × ${num(i.errorCost)} kr` : 'Undvikna dokumentfel räknas inte in', r.errors], ['Licens', 'Fast månadskostnad', -i.fee], ['Netto', 'Tid + fel − licens', r.net]] as [string, string, number][]).map(([k, f, v]) => <tr key={k} className={cls(k === 'Netto' && 'font-semibold')}><Td>{k}</Td><Td className="tnum text-ink-2">{f}</Td><Td right className="whitespace-nowrap">{v < 0 ? '−' : ''}{money(Math.abs(v))}</Td></tr>)}</tbody></Table>
          <p className="mt-3 text-[13px] text-ink-2">Licensen är täckt när minst <span className="tnum font-medium">{r.breakEven === null ? '–' : `${num1(r.breakEven)} minuter`}</span> sparas per försändelse. ROI = netto ÷ licenskostnad. Första året ingår eventuell införandekostnad i både netto och kostnad.</p></Card>
        <ChartCard title="Ackumulerat netto första året" sub={i.setup ? 'Månad 0 är införandet' : 'Illustrativt, utan införandekostnad'} kind="area" data={months} x="x" series={[{ key: 'v', label: 'Ackumulerat netto' }]} unit="kr" fmt={(n) => (Math.abs(n) >= 1e6 ? `${num1(n / 1e6)} mn` : Math.abs(n) >= 1e4 ? `${num(n / 1000)} tkr` : num(n))} height={210} target="Månad" />
        <Notice tone="warn" title="Illustrativa antaganden">Värdena är inte uppmätta hos någon kund. Frigjord tid blir en besparing först när den används till annat eller minskar kostnader. Pröva antagandena i en pilot med mätning före och efter.</Notice>
      </div>
    </div>
  )
}
function RoiField({ f, v, on }: { f: (typeof ROI_FIELDS)[number]; v: number; on: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null), clamp = (n: number) => Math.min(f.max, Math.max(f.min, n))
  return <Field label={f.label} hint={f.hint}>{(id) => <div className="flex items-center gap-3"><input type="range" aria-label={`${f.label}, reglage`} min={f.min} max={f.max} step={f.step} value={v} onChange={(e) => on(Number(e.target.value))} className="h-6 min-w-0 flex-1 accent-cobalt-600" /><span className="relative w-32"><Input id={id} inputMode="decimal" className="tnum pr-10 text-right" value={t ?? (Number.isInteger(v) ? num(v) : num1(v))} onFocus={(e) => { setT(String(v)); requestAnimationFrame(() => e.target.select()) }} onChange={(e) => { setT(e.target.value); const n = parseNumber(e.target.value); if (n !== null && n >= f.min && n <= f.max) on(n) }} onBlur={() => { const n = parseNumber(t); if (n !== null) on(clamp(n)); setT(null) }} /><span className="pointer-events-none absolute top-2 right-3 text-ink-3">{f.unit}</span></span></div>}</Field>
}
