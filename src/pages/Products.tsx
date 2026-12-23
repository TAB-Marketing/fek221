import { Check, Download, FileUp, PackageSearch, Pencil, Plus, RefreshCw, ScanSearch, Sparkles, UploadCloud } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { COUNTRIES, country, kn8, tariff } from '@/data/nomenclature'
import { party, SUPPLIERS } from '@/data/parties'
import { CATEGORIES, FAMILIES, FAMILY } from '@/data/products'
import { affects } from '@/data/regulations'
import type { Product, ProductStatus } from '@/data/types'
import { DEMO_TODAY } from '@/lib/date'
import { columnOf, download, readTable, toCsv, toXlsx, type Row } from '@/lib/files'
import { code, date, dateTime, duty, money, num, parseNumber, pct } from '@/lib/format'
import { rateLabel, rateText } from '@/lib/rate'
import { RateBadge, RateSource } from '@/ui/rate'
import { countryFromText } from '@/data/nomenclature'
import { checkProduct, suggestFor } from '@/engine/productCheck'
import { DOC } from '@/engine/documents'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Checkbox, ConfirmModal, Dl, Drawer, Empty, Field, IconButton, Input, Menu, MenuItem, Modal, Notice, Page, Pager, ProductBadge, Progress, SearchInput, Select, ShipBadge, type SortDir, Table, Tabs, Td, Th } from '@/ui'
import { Comments } from '@/ui/Comments'
import { Code, imageUrl, Thumb } from '@/ui/product'

const STATUSES: ProductStatus[] = ['Verifierad', 'Behöver granskas', 'Saknar varukod', 'Inaktuell varukod', 'Möjlig felklassificering', 'Väntar på komplettering']
const GROUPS: Record<string, { label: string; test: (p: Product) => boolean }> = { avvikelser: { label: 'Alla avvikelser', test: (p) => p.status !== 'Verifierad' }, granskas: { label: 'Behöver granskas, alla typer', test: (p) => p.status !== 'Verifierad' && p.status !== 'Saknar varukod' }, 'saknar-material': { label: 'Saknar material', test: (p) => !p.material } }
type SortKey = 'sku' | 'name' | 'category' | 'origin' | 'code' | 'suggested' | 'duty' | 'lastChecked' | 'status'

export function Products() {
  const s = useStore(), nav = useNavigate()
  const [qs, setQs] = useSearchParams()
  const status = qs.get('status') ?? '', land = qs.get('land') ?? '', kalla = qs.get('kalla') ?? '', kat = qs.get('kategori') ?? ''
  const [q, setQ] = useState(''), dq = useDeferredValue(q)
  const [sort, setSort] = useState<{ k: SortKey; d: SortDir } | null>(null)
  const [page, setPage] = useState(0), [size, setSize] = useState(25)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [approve, setApprove] = useState(false), [imp, setImp] = useState(false)
  const setParam = (k: string, v: string) => { const n = new URLSearchParams(qs); if (v) n.set(k, v); else n.delete(k); setQs(n, { replace: true }) }
  useEffect(() => { setPage(0); setSel(new Set()) }, [status, land, kalla, kat, dq, size])
  const rows = useMemo(() => {
    const t = dq.trim().toLowerCase(), digits = t.replace(/\s/g, ''), byCode = /^\d{4,}$/.test(digits)
    const g = GROUPS[status]
    const out = s.products.filter((p) => (!status || (g ? g.test(p) : p.status === status)) && (!land || p.origin === land) && (!kalla || p.source === kalla) && (!kat || p.category === kat) && (!t || p.sku.toLowerCase().includes(t) || p.name.toLowerCase().includes(t) || (byCode && !!p.code?.startsWith(digits)) || party(p.supplierId).name.toLowerCase().includes(t)))
    if (sort) { const m = sort.d === 'asc' ? 1 : -1; out.sort((a, b) => { const x = a[sort.k] ?? '', y = b[sort.k] ?? ''; return (typeof x === 'number' || typeof y === 'number' ? Number(x === '' ? -1 : x) - Number(y === '' ? -1 : y) : x < y ? -1 : x > y ? 1 : 0) * m }) }
    return out
  }, [s.products, status, land, kalla, kat, dq, sort])
  const pages = Math.ceil(rows.length / size), view = rows.slice(page * size, (page + 1) * size)
  const allView = view.length > 0 && view.every((p) => sel.has(p.id))
  const toggle = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n) }
  const th = (k: SortKey, label: string, right?: boolean) => <Th right={right} active={sort?.k === k} dir={sort?.d} sort={() => setSort(sort?.k === k ? (sort.d === 'asc' ? { k, d: 'desc' } : null) : { k, d: 'asc' })}>{label}</Th>
  const selected = [...sel].map((id) => s.product(id)).filter((p): p is Product => !!p)
  const ready = selected.filter((p) => (p.suggested || p.code) && p.material && p.origin)
  const exportRows = (kind: 'csv' | 'xlsx') => {
    const head = ['Artikelnummer', 'Produktnamn', 'Kategori', 'Ursprungsland', 'Material', 'Varukod', 'Föreslagen varukod', 'Tullsats %', 'Tullsatsens källa', 'Senast kontrollerad', 'Status', 'Leverantör', 'Vikt kg', 'Pris SEK']
    const src = sel.size ? selected : rows
    const body = src.map((p) => [p.sku, p.name, p.category, country(p.origin), p.material, p.code, p.suggested, p.duty, p.code ? rateLabel(p.code) : '', p.lastChecked, p.status, party(p.supplierId).name, p.weight, p.price])
    if (kind === 'csv') download('clearport-produkter.csv', toCsv(head, body), 'text/csv;charset=utf-8'); else download('clearport-produkter.xlsx', toXlsx('Produkter', head, body))
    s.toast(`${num(src.length)} produkter är exporterade.`)
  }
  const open = (id: string) => setParam('produkt', id)
  const pid = qs.get('produkt')
  const filtered = !!(status || land || kalla || kat || q)
  return (
    <Page title="Produktregister" sub={`${num(s.counts.total)} produkter, varav ${pct((s.counts.Verifierad / s.counts.total) * 100)} verifierade`} actions={<>
      <Menu trigger={({ toggle, open: o }) => <Button icon={Download} aria-expanded={o} onClick={toggle}>Exportera</Button>}>{(c) => <><MenuItem onClick={() => { c(); exportRows('xlsx') }}>Excel (.xlsx)</MenuItem><MenuItem onClick={() => { c(); exportRows('csv') }}>CSV (.csv)</MenuItem><p className="px-2.5 py-1.5 text-xs text-ink-3">{sel.size ? `${num(sel.size)} markerade` : `${num(rows.length)} i aktuellt urval`}</p></>}</Menu>
      <Button icon={FileUp} onClick={() => setImp(true)}>Importera</Button><Button icon={Plus} onClick={() => setParam('ny', '1')}>Lägg till produkt</Button>
      <Button variant="primary" icon={RefreshCw} disabled={s.registryScan.phase === 'running'} onClick={() => void s.scan()}>Analysera hela produktregistret</Button></>}>
      <ScanPanel />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Sök artikel, namn, kod eller leverantör" className="w-full sm:w-72" />
          <Select aria-label="Filtrera på status" value={status} onChange={(e) => setParam('status', e.target.value)} className="w-52"><option value="">Alla statusar</option>{STATUSES.map((x) => <option key={x} value={x}>{x} ({num(s.counts.byStatus[x])})</option>)}<optgroup label="Grupper">{Object.entries(GROUPS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}</optgroup></Select>
          <Select aria-label="Filtrera på kategori" value={kat} onChange={(e) => setParam('kategori', e.target.value)} className="w-44"><option value="">Alla kategorier</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
          <Select aria-label="Filtrera på ursprungsland" value={land} onChange={(e) => setParam('land', e.target.value)} className="w-40"><option value="">Alla länder</option>{Object.entries(COUNTRIES).map(([k, c]) => <option key={k} value={k}>{c.name}</option>)}</Select>
          <Select aria-label="Filtrera på källa" value={kalla} onChange={(e) => setParam('kalla', e.target.value)} className="w-40"><option value="">Alla källor</option>{['Register', 'Dynamics 365', 'Filimport', 'Manuell', 'AI-klassificering'].map((c) => <option key={c}>{c}</option>)}</Select>
          {filtered && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setQs({}, { replace: true }) }}>Rensa filter</Button>}
        </div>
        {sel.size > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-line bg-cobalt-50 px-4 py-2"><p className="tnum mr-2 text-[13px] font-medium">{num(sel.size)} markerade</p>{sel.size < rows.length && rows.length <= 5000 && <Button size="sm" variant="ghost" onClick={() => setSel(new Set(rows.map((p) => p.id)))}>Markera alla {num(rows.length)}</Button>}
          <Button size="sm" icon={Sparkles} onClick={() => { if (!s.guard('klassificera')) return; const n = s.suggestProducts([...sel]); s.toast(`${num(n)} förslag skapade. ${sel.size - n ? `${num(sel.size - n)} saknar material och hoppades över.` : 'Granska och godkänn dem.'}`) }}>Massklassificera</Button>
          <Button size="sm" icon={Check} onClick={() => setApprove(true)}>Godkänn efter granskning</Button><Button size="sm" icon={UploadCloud} onClick={() => s.syncProducts([...sel])}>Synkronisera till ERP</Button><Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Avmarkera</Button></div>}
        <Table className="[&_td]:px-2 [&_th]:px-2"><thead><tr><Th className="w-10"><Checkbox hideLabel label="Markera alla på sidan" checked={allView} indeterminate={!allView && view.some((p) => sel.has(p.id))} onChange={(v) => { const n = new Set(sel); view.forEach((p) => (v ? n.add(p.id) : n.delete(p.id))); setSel(n) }} /></Th><Th><span className="sr-only">Bild</span></Th>{th('sku', 'Artikelnr')}{th('name', 'Produktnamn')}{th('category', 'Kategori')}{th('origin', 'Ursprung')}{th('code', 'Varukod')}{th('suggested', 'Föreslagen kod')}{th('duty', 'Tullsats', true)}{th('lastChecked', 'Kontrollerad')}{th('status', 'Status')}<Th>Åtgärder</Th></tr></thead>
          <tbody>{view.map((p) => (
            <tr key={p.id} onClick={() => open(p.id)} className="cursor-pointer transition-colors hover:bg-canvas">
              <Td onClick={(e) => e.stopPropagation()}><Checkbox hideLabel label={`Markera ${p.sku}`} checked={sel.has(p.id)} onChange={() => toggle(p.id)} /></Td><Td><Thumb p={p} /></Td><Td className="tnum whitespace-nowrap">{p.sku}</Td>
              <Td className="max-w-52"><button type="button" onClick={(e) => { e.stopPropagation(); open(p.id) }} className="block min-h-6 max-w-full truncate text-left font-medium hover:underline">{p.name}</button></Td><Td className="max-w-32 truncate text-ink-2">{p.category}</Td><Td className={p.origin ? '' : 'text-err'}>{country(p.origin)}</Td><Td><Code c={p.code} /></Td><Td>{p.suggested && p.suggested !== p.code ? <Code c={p.suggested} className="font-medium text-cobalt-700" /> : '–'}</Td><Td right className="whitespace-nowrap">{p.code ? duty(p.duty) : '–'}</Td><Td className="tnum whitespace-nowrap">{date(p.lastChecked)}</Td><Td><ProductBadge s={p.status} /></Td>
              <Td onClick={(e) => e.stopPropagation()}><div className="flex"><IconButton label={`Klassificera ${p.sku}`} icon={ScanSearch} onClick={() => { s.classifyProduct(p); nav('/klassificering') }} /><IconButton label={`Redigera ${p.sku}`} icon={Pencil} onClick={() => { const n = new URLSearchParams(qs); n.set('produkt', p.id); n.set('redigera', '1'); setQs(n, { replace: true }) }} /></div></Td>
            </tr>))}</tbody></Table>
        {!view.length && <Empty icon={PackageSearch} title="Inga produkter matchar urvalet">Ändra sökningen eller rensa filtren.</Empty>}
        <Pager page={page} pages={pages} total={rows.length} size={size} onPage={setPage} onSize={setSize} />
      </Card>
      {pid && s.product(pid) && <ProductDrawer key={pid} p={s.product(pid)!} edit={qs.get('redigera') === '1'} onClose={() => { const n = new URLSearchParams(qs); n.delete('produkt'); n.delete('redigera'); setQs(n, { replace: true }) }} />}
      {qs.get('ny') && <NewProduct onClose={() => setParam('ny', '')} onCreated={(id) => { const n = new URLSearchParams(); n.set('produkt', id); setQs(n, { replace: true }) }} />}
      {imp && <ImportModal onClose={() => setImp(false)} />}
      <ConfirmModal open={approve} onClose={() => setApprove(false)} title={`Godkänn ${num(ready.length)} klassificeringar`} confirm="Godkänn internt" check={s.settings.rules.humanReview ? 'Jag har granskat förslagen och ansvarar för beslutet' : undefined}
        text={<p>{num(ready.length)} av {num(sel.size)} markerade produkter har kod, material och ursprung och kan godkännas. {sel.size - ready.length > 0 && `${num(sel.size - ready.length)} hoppas över.`} Godkännandet är internt och inget myndighetsbeslut.</p>} onConfirm={() => { const n = s.approveProducts(ready.map((p) => p.id)); if (n) { s.toast(`${num(n)} produkter är godkända internt.`); setSel(new Set()) } }}>
        <div className="max-h-52 overflow-y-auto rounded-lg border border-line scroll-thin"><Table><thead><tr><Th>Artikel</Th><Th>Före</Th><Th>Efter</Th></tr></thead><tbody>{ready.slice(0, 100).map((p) => <tr key={p.id}><Td className="h-9">{p.sku}</Td><Td className="h-9"><Code c={p.code} /></Td><Td className="h-9 font-medium"><Code c={p.suggested ?? p.code} /></Td></tr>)}</tbody></Table></div>
      </ConfirmModal>
    </Page>
  )
}

function ScanPanel() {
  const { registryScan: x, closeScan } = useStore()
  const [, setQs] = useSearchParams()
  if (x.phase === 'idle') return null
  const total = Object.values(x.found).reduce((a, b) => a + (b ?? 0), 0), done = x.phase === 'done'
  return (
    <Card className="mb-5 animate-rise" title={done ? 'Analysen är klar' : x.scope === 'erp' ? 'Analyserar importerade produkter' : 'Analyserar produktregistret'} action={done && <Button size="sm" onClick={closeScan}>Stäng</Button>}>
      <Progress value={(x.progress / x.total) * 100} label="Analysens förlopp" tone={done ? 'ok' : 'cobalt'} />
      <p className="tnum mt-2 text-[13px] text-ink-2" aria-live="polite">{num(x.progress)} av {num(x.total)} produkter kontrollerade. {num(total)} avvikelser{done ? ` och ${num(x.total - total)} utan anmärkning` : ' hittills'}.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-5">{STATUSES.slice(1).map((k) => <button key={k} type="button" disabled={!done || !x.found[k]} onClick={() => setQs({ status: k, ...(x.scope === 'erp' ? { kalla: 'Dynamics 365' } : {}) })} className="rounded-lg border border-line px-3 py-2 text-left transition-colors enabled:hover:border-cobalt-200 enabled:hover:bg-cobalt-50"><span className="tnum block text-lg font-semibold">{num(x.found[k] ?? 0)}</span><span className="text-[13px] text-ink-2">{k}</span></button>)}</div>
      {done && total > 0 && <p className="mt-3 text-[13px] text-ink-3">Välj en ruta för att visa produkterna. Avvikelser utan material behöver kompletteras innan en kod kan föreslås.</p>}
    </Card>
  )
}

function ProductDrawer({ p, edit, onClose }: { p: Product; edit: boolean; onClose: () => void }) {
  const s = useStore(), nav = useNavigate()
  const [tab, setTab] = useState<'info' | 'links' | 'regs' | 'history' | 'comments'>('info')
  const [editing, setEditing] = useState(edit), [ask, setAsk] = useState(false)
  const ships = s.shipments.filter((x) => x.lines.some((l) => l.productId === p.id)).reverse()
  const regs = s.regs.filter((r) => r.live && affects(r, p))
  const history = s.audit.filter((a) => a.link?.includes(`produkt=${p.id}`) || a.object.startsWith(`${p.sku} `))
  const docs = ships.slice(0, 4).flatMap((x) => s.docsOf(x.id).map((d) => ({ d, x })))
  const sup = party(p.supplierId), diff = !!p.suggested && p.suggested !== p.code, can = !!(p.suggested || p.code) && !!p.material && !!p.origin
  const cur = tariff(p.code), sug = tariff(p.suggested)
  return (
    <Drawer open onClose={onClose} width="max-w-2xl" title={<div className="flex items-start gap-3"><Thumb p={p} size={52} /><div className="min-w-0"><p className="truncate">{p.name}</p><p className="tnum text-[13px] font-normal text-ink-3">{p.sku}</p><div className="mt-1"><ProductBadge s={p.status} /></div></div></div>}
      footer={editing ? undefined : <><Button variant="primary" icon={ScanSearch} onClick={() => { s.classifyProduct(p); nav('/klassificering') }}>Klassificera med AI</Button>{(p.status !== 'Verifierad' || diff) && <Button icon={Check} disabled={!can} title={can ? undefined : 'Kod, material och ursprung krävs'} onClick={() => setAsk(true)}>Godkänn internt</Button>}<Button icon={Pencil} onClick={() => setEditing(true)}>Redigera</Button>{!p.erpSynced && p.status === 'Verifierad' && <Button icon={UploadCloud} onClick={() => s.syncProducts([p.id])}>Synkronisera till ERP</Button>}</>}>
      {editing ? <ProductForm p={p} onCancel={() => setEditing(false)} onSave={(x) => { s.editProduct(p.id, x); setEditing(false) }} /> : <>
        <Tabs label="Produktens uppgifter" value={tab} onChange={setTab} tabs={[{ id: 'info', label: 'Översikt' }, { id: 'links', label: 'Försändelser och dokument', count: ships.length }, { id: 'regs', label: 'Regeländringar', count: regs.length }, { id: 'history', label: 'Historik', count: history.length }, { id: 'comments', label: 'Kommentarer', count: s.comments.filter((c) => c.ref === p.id).length }]} />
        {tab === 'info' && <div className="space-y-5">
          {p.status !== 'Verifierad' && <Notice tone="warn" title={p.reason}>{!p.material ? 'Ange material för att kunna få ett förslag.' : !p.origin ? 'Ange ursprungsland. Det påverkar tullsats och åtgärder.' : p.suggested ? 'Granska förslaget nedan.' : 'Klassificera produkten eller bekräfta den registrerade koden.'}</Notice>}
          <section><h3 className="mb-2 font-semibold">Klassificering</h3>
            <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">{([['Registrerad kod', p.code, cur], ['Föreslagen kod', diff ? p.suggested : null, sug]] as const).map(([l, c, t]) => <div key={l} className="bg-surface p-3.5"><p className="text-xs text-ink-3">{l}</p><p className="tnum mt-0.5 text-lg font-semibold"><Code c={c} /></p><p className="mt-0.5 text-[13px] text-ink-2">{c ? t?.text ?? 'Text saknas i demoutdraget' : l === 'Registrerad kod' ? 'Ingen kod registrerad' : 'Inget avvikande förslag'}</p>{c && <div className="mt-2 space-y-1 text-[13px]"><p className="flex flex-wrap items-center gap-2">Tullsats: <span className="tnum font-medium">{rateText(c)}</span><RateBadge c={c} /></p><RateSource c={c} origin={p.origin} /></div>}</div>)}</div>
            {diff && p.code && cur && sug && <p className="mt-2 text-[13px] text-ink-2">Skillnad: {kn8(p.code).slice(0, 4) === kn8(p.suggested).slice(0, 4) ? `samma rubrik (${kn8(p.code).slice(0, 4)}), olika undernummer` : `olika rubriker, ${kn8(p.code).slice(0, 4)} och ${kn8(p.suggested).slice(0, 4)}`}.{cur.duty !== null && sug.duty !== null && ` Tullsatsen går från ${duty(cur.duty)} till ${duty(sug.duty)}.`}</p>}
            <p className="mt-2 text-[13px] text-ink-3">Senast kontrollerad {date(p.lastChecked)}. {p.erpSynced ? 'Synkad med ERP.' : 'Inte synkad med ERP.'} Källa: {p.source}.</p></section>
          <section><h3 className="mb-2 font-semibold">Produktinformation</h3>{p.image && <img src={imageUrl(p.image)} alt={p.name} className="mb-3 h-52 w-full rounded-lg border border-line object-cover" />}
            <Dl rows={[['Kategori', p.category], ['Användning', p.usage], ['Material', p.material ?? <span className="text-err">Saknas</span>], ['Ursprungsland', p.origin ? country(p.origin) : <span className="text-err">Saknas</span>], ['Vikt per enhet', `${String(p.weight).replace('.', ',')} kg`], ['Pris per enhet', money(p.price)]]} /></section>
          <section><h3 className="mb-2 font-semibold">Leverantör</h3><Dl rows={[['Namn', sup.name], ['Land', country(sup.country)], ['Kontakt', sup.contact], ['E-post', sup.email]]} /></section>
        </div>}
        {tab === 'links' && <div className="space-y-5">{ships.length ? <><ul className="divide-y divide-line-2 rounded-lg border border-line">{ships.slice(0, 12).map((x) => <li key={x.id}><Link to={`/forsandelser/${x.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-canvas"><span><span className="font-medium">{x.id}</span><span className="tnum block text-[13px] text-ink-3">{num(x.lines.find((l) => l.productId === p.id)!.qty)} st · {date(x.etd)}</span></span><ShipBadge s={x.status} /></Link></li>)}</ul>
          <section><h3 className="mb-2 font-semibold">Kopplade dokument</h3><ul className="divide-y divide-line-2 rounded-lg border border-line">{docs.slice(0, 12).map(({ d, x }) => <li key={d.id}><Link to={`/dokument?forsandelse=${x.id}`} className="flex justify-between gap-3 px-3.5 py-2 hover:bg-canvas"><span>{DOC[d.type].sv} {d.fields.docNo}</span><span className="text-[13px] text-ink-3">{x.id}, v{d.version}</span></Link></li>)}{!docs.length && <li className="px-3.5 py-3 text-[13px] text-ink-3">Inga dokument ännu.</li>}</ul></section></> : <Empty title="Produkten finns inte i någon försändelse"><Link className="font-medium text-cobalt-700 hover:underline" to={`/forsandelser/ny?produkt=${p.id}`}>Skapa en försändelse med produkten</Link></Empty>}</div>}
        {tab === 'regs' && (regs.length ? <ul className="space-y-2">{regs.map((r) => <li key={r.id}><Link to={`/regelbevakning/${r.id}`} className="block rounded-lg border border-line px-3.5 py-2.5 hover:bg-canvas"><span className="flex justify-between gap-3"><span className="font-medium">{r.title}</span><Badge tone={r.simulated ? 'neutral' : 'info'}>{r.simulated ? 'Simulerad' : 'Verklig'}</Badge></span><span className="text-[13px] text-ink-3">Gäller {date(r.effective)}. {r.action}</span></Link></li>)}</ul> : <Empty title="Inga bevakade regeländringar berör produkten" />)}
        {tab === 'history' && <ol className="space-y-3">{history.map((a) => <li key={a.id} className="border-l-2 border-line pl-3.5"><p className="font-medium">{a.action}</p>{(a.before || a.after) && <p className="tnum text-[13px]">{a.before ?? '–'} <span className="text-ink-3">till</span> {a.after ?? '–'}</p>}<p className="text-[13px] text-ink-3">{a.user} · {dateTime(a.at)} · {a.ruleVersion}</p></li>)}<li className="border-l-2 border-line pl-3.5"><p className="font-medium">Senaste registrerade kontroll</p><p className="tnum text-[13px]">{code(p.code)}</p><p className="text-[13px] text-ink-3">{date(p.lastChecked)}</p></li></ol>}
        {tab === 'comments' && <Comments id={p.id} />}
      </>}
      <ConfirmModal open={ask} onClose={() => setAsk(false)} title="Godkänn klassificeringen internt" confirm="Godkänn internt" check={s.settings.rules.humanReview ? 'Jag har granskat koden och ansvarar för beslutet' : undefined} text={<p>{p.sku} får koden <Code c={p.suggested ?? p.code} className="font-medium text-ink" />. {ships.some((x) => x.status !== 'Levererad') && diff ? 'Pågående försändelser med produkten behöver då kontrolleras på nytt.' : ''}</p>} onConfirm={() => { if (s.approveProducts([p.id])) s.toast(`${p.sku} är godkänd internt.`) }} />
    </Drawer>
  )
}

export function ProductForm({ p, onSave, onCancel }: { p?: Product; onSave: (x: Partial<Product>) => void; onCancel: () => void }) {
  const [f, setF] = useState({ sku: p?.sku ?? '', name: p?.name ?? '', family: p?.family ?? 'kontorsstol', origin: p?.origin ?? '', supplierId: p?.supplierId ?? 'S01', material: p?.material ?? '', usage: p?.usage ?? '', code: code(p?.code).replace('–', ''), weight: String(p?.weight ?? '').replace('.', ','), price: String(p?.price ?? '') })
  const [err, setErr] = useState<Record<string, string>>({})
  const skus = useStore((s) => s.products)
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const submit = () => {
    const c = f.code.replace(/\s/g, ''), e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Ange ett produktnamn.'
    if (!p && !f.sku.trim()) e.sku = 'Ange ett artikelnummer.'
    if (!p && skus.some((x) => x.sku.toLowerCase() === f.sku.trim().toLowerCase())) e.sku = 'Artikelnumret finns redan.'
    if (c && !/^\d{8}(\d{2})?$/.test(c)) e.code = 'Varukoden ska ha 8 siffror (KN) eller 10 siffror (TARIC).'
    if (parseNumber(f.weight) === null || parseNumber(f.weight)! <= 0) e.weight = 'Ange vikten i kilo, större än noll.'
    setErr(e)
    if (Object.keys(e).length) return
    onSave({ ...(p ? {} : { sku: f.sku.trim() }), name: f.name.trim(), family: f.family, category: FAMILY.get(f.family)!.category, origin: f.origin || null, supplierId: f.supplierId, material: f.material.trim() || null, usage: f.usage.trim() || FAMILY.get(f.family)!.usage, code: c || null, weight: parseNumber(f.weight)!, price: parseNumber(f.price) ?? 0 })
  }
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <Field label="Artikelnummer" error={err.sku}>{(id) => <Input id={id} value={f.sku} onChange={up('sku')} disabled={!!p} aria-invalid={!!err.sku} />}</Field><Field label="Produktnamn" error={err.name}>{(id) => <Input id={id} value={f.name} onChange={up('name')} aria-invalid={!!err.name} />}</Field>
      <Field label="Varugrupp">{(id) => <Select id={id} value={f.family} onChange={up('family')}>{FAMILIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field><Field label="Ursprungsland">{(id) => <Select id={id} value={f.origin} onChange={up('origin')}><option value="">Okänt</option>{Object.entries(COUNTRIES).map(([k, c]) => <option key={k} value={k}>{c.name}</option>)}</Select>}</Field>
      <Field label="Material" hint="Till exempel stål och textil">{(id) => <Input id={id} value={f.material} onChange={up('material')} />}</Field><Field label="Användning">{(id) => <Input id={id} value={f.usage} onChange={up('usage')} />}</Field>
      <Field label="Varukod" error={err.code} hint="8 eller 10 siffror. En ändrad kod måste godkännas.">{(id) => <Input id={id} value={f.code} onChange={up('code')} inputMode="numeric" aria-invalid={!!err.code} />}</Field><Field label="Leverantör">{(id) => <Select id={id} value={f.supplierId} onChange={up('supplierId')}>{SUPPLIERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
      <Field label="Vikt per enhet, kg" error={err.weight}>{(id) => <Input id={id} value={f.weight} onChange={up('weight')} inputMode="decimal" aria-invalid={!!err.weight} />}</Field><Field label="Pris per enhet, SEK">{(id) => <Input id={id} value={f.price} onChange={up('price')} inputMode="decimal" />}</Field>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" variant="primary">Spara</Button><Button onClick={onCancel}>Avbryt</Button></div>
    </form>
  )
}
const made = (x: Partial<Product>, source: Product['source'], n: number): Product => {
  const c = x.code ?? null
  const p: Product = { id: `N${Date.now().toString(36)}${n}`, sku: x.sku!, name: x.name!, family: x.family!, category: x.category!, origin: x.origin ?? null, supplierId: x.supplierId ?? 'S01', material: x.material ?? null, usage: x.usage ?? '', code: c, suggested: null, duty: tariff(c)?.duty ?? null, lastChecked: DEMO_TODAY, status: 'Behöver granskas', reason: 'Ny produkt, väntar på granskning', weight: x.weight ?? 1, price: x.price ?? 0, erpSynced: false, source }
  const r = checkProduct(p, false)
  return r.status === 'Verifierad' ? { ...p, suggested: c } : { ...p, ...r, suggested: r.suggested ?? suggestFor(p) }
}
function NewProduct({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const s = useStore()
  return <Modal open onClose={onClose} title="Lägg till produkt" wide><ProductForm onCancel={onClose} onSave={(x) => { if (!s.guard('klassificera')) return; const p = made(x, 'Manuell', 0); s.addProducts([p]); s.log({ area: 'Produkt', action: 'Produkt tillagd', object: `${p.sku} ${p.name}`, link: `/produkter?produkt=${p.id}`, after: code(p.code) }); s.toast('Produkten är tillagd.'); onCreated(p.id) }} /></Modal>
}
const familyFrom = (t: string) => { const x = t.toLowerCase(); return FAMILIES.find((f) => x.includes(f.name.toLowerCase()) || x.includes(f.id)) ?? FAMILIES.find((f) => x.includes(f.category.toLowerCase())) }
export function rowsToProducts(rows: Row[], taken: Set<string>): { ok: Product[]; bad: string[] } {
  const ok: Product[] = [], bad: string[] = [], seen = new Set(taken)
  rows.forEach((r, i) => {
    const sku = columnOf(r, 'artikelnummer', 'artikelnr', 'artikel', 'sku', 'item'), name = columnOf(r, 'produktnamn', 'namn', 'benämning', 'name', 'description')
    if (!sku || !name) return bad.push(`Rad ${i + 2}: artikelnummer eller namn saknas`)
    if (seen.has(sku.toLowerCase())) return bad.push(`Rad ${i + 2}: ${sku} finns redan`)
    const fam = familyFrom(`${name} ${columnOf(r, 'varugrupp', 'kategori', 'category')}`)
    if (!fam) return bad.push(`Rad ${i + 2}: varugruppen för ${name} kunde inte avgöras`)
    seen.add(sku.toLowerCase())
    ok.push(made({ sku, name, family: fam.id, category: fam.category, supplierId: fam.suppliers[0], usage: fam.usage, origin: countryFromText(columnOf(r, 'ursprung', 'land', 'origin', 'country')), material: columnOf(r, 'material') || null, code: columnOf(r, 'varukod', 'kn', 'taric', 'hs', 'code').replace(/\D/g, '') || null, weight: parseNumber(columnOf(r, 'vikt', 'weight')) ?? fam.weight[0], price: parseNumber(columnOf(r, 'pris', 'price')) ?? 0 }, 'Filimport', i))
  })
  return { ok, bad }
}
export const TEMPLATE_HEAD = ['Artikelnummer', 'Produktnamn', 'Varugrupp', 'Ursprungsland', 'Material', 'Varukod', 'Vikt', 'Pris']
export const TEMPLATE_ROWS = [['EX-1001', 'Kontorsstol Test, svart', 'Kontorsstol', 'Kina', 'Stål och textil', '', '12,5', '480'], ['EX-1002', 'Trappstege Test, 4 steg', 'Trappstege', 'Kina', 'Aluminium', '76169990', '4,8', '310'], ['EX-1003', 'Skyddshandske Test', 'Skyddshandske', 'Indien', '', '', '0,07', '22']]
function ImportModal({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [res, setRes] = useState<{ ok: Product[]; bad: string[]; name: string } | null>(null), [err, setErr] = useState('')
  const read = async (file?: File) => { if (!file) return; setErr(''); try { setRes({ ...rowsToProducts(await readTable(file), new Set(s.products.map((p) => p.sku.toLowerCase()))), name: file.name }) } catch (e) { setRes(null); setErr(e instanceof Error ? e.message : 'Filen kunde inte läsas.') } }
  return (
    <Modal open onClose={onClose} wide title="Importera produkter" sub="Excel (.xlsx) eller CSV. Filen läses i webbläsaren och skickas ingenstans." footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" disabled={!res?.ok.length} onClick={() => { if (!s.guard('klassificera')) return; s.addProducts(res!.ok); s.log({ area: 'Produkt', action: 'Produkter importerade från fil', object: res!.name, link: '/produkter?kalla=Filimport', after: `${res!.ok.length} produkter` }); s.toast(`${res!.ok.length} produkter är importerade.`); onClose() }}>Importera {res?.ok.length ?? 0} produkter</Button></>}>
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void read(e.dataTransfer.files[0]) }} className="flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-ink-3/50 bg-canvas px-6 py-8 text-center transition-colors hover:border-cobalt-600 hover:bg-cobalt-50 has-focus-visible:outline-2 has-focus-visible:outline-cobalt-600"><FileUp size={20} className="mb-2 text-ink-3" aria-hidden /><span className="font-medium">Släpp en fil här eller välj från datorn</span><span className="text-[13px] text-ink-3">Kolumner: {TEMPLATE_HEAD.join(', ')}</span><input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => void read(e.target.files?.[0])} /></label>
      <button type="button" className="mt-2 text-[13px] font-medium text-cobalt-700 hover:underline" onClick={() => download('clearport-importmall.xlsx', toXlsx('Produkter', TEMPLATE_HEAD, TEMPLATE_ROWS))}>Ladda ner mall med exempelrader</button>
      {err && <Notice tone="err" className="mt-4">{err}</Notice>}
      {res && <div className="mt-4 space-y-3"><p><span className="font-medium">{res.name}</span>: {res.ok.length} rader kan importeras{res.bad.length ? `, ${res.bad.length} hoppas över` : ''}.</p>{res.ok.length > 0 && <div className="max-h-60 overflow-y-auto rounded-lg border border-line scroll-thin"><Table><thead><tr><Th>Artikel</Th><Th>Namn</Th><Th>Ursprung</Th><Th>Kod</Th><Th>Förslag</Th><Th>Status</Th></tr></thead><tbody>{res.ok.slice(0, 50).map((p) => <tr key={p.id}><Td>{p.sku}</Td><Td>{p.name}</Td><Td>{country(p.origin)}</Td><Td><Code c={p.code} /></Td><Td><Code c={p.suggested} /></Td><Td><ProductBadge s={p.status} /></Td></tr>)}</tbody></Table></div>}{res.bad.length > 0 && <Notice tone="warn" title="Rader som hoppas över"><ul>{res.bad.slice(0, 6).map((b) => <li key={b}>{b}</li>)}</ul></Notice>}</div>}
    </Modal>
  )
}
