import { Bell, BellOff, Check, ExternalLink, Scale, ScanSearch, UploadCloud, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { country, tariff } from '@/data/nomenclature'
import { affects, REG_CATEGORIES } from '@/data/regulations'
import type { Product, Regulation, Shipment } from '@/data/types'
import { DEMO_TODAY, daysBetween } from '@/lib/date'
import { cls, code, date, duty, money, num, num1 } from '@/lib/format'
import { type State, useStore } from '@/store/store'
import { Badge, Button, Card, Checkbox, ConfirmModal, Dl, Empty, Field, Modal, Notice, Page, ProductBadge, SearchInput, Select, ShipBadge, Switch, Table, Td, Th } from '@/ui'
import { Code, Thumb } from '@/ui/product'

/** Påverkan räknas på varuvärdet i pågående försändelser med berörda produkter. Den är alltså ett golv, inte en årsprognos. */
export function impact(r: Regulation, products: Product[], shipments: Shipment[], linesOf: State['linesOf']) {
  const hit = products.filter((p) => affects(r, p)), ids = new Set(hit.map((p) => p.id))
  const ships = shipments.filter((s) => s.status !== 'Levererad' && s.lines.some((l) => ids.has(l.productId)))
  const value = ships.reduce((a, s) => { const ps = linesOf(s), w = ps.map((p, i) => p.price * (s.lines[i]?.qty ?? 0)), t = w.reduce((x, y) => x + y, 0) || 1; return a + s.value * (w.reduce((x, y, i) => x + (ids.has(ps[i].id) ? y : 0), 0) / t) }, 0)
  return { hit, ships, value, cost: r.dutyDelta === undefined ? null : (value * r.dutyDelta) / 100 }
}
const tone = (s: Regulation['status']) => (s === 'Ny' ? 'info' : s === 'Pågår' ? 'warn' : 'ok')
const costText = (c: number | null, unknown?: boolean) => (unknown ? 'Inte beräknad' : c === null ? 'Ingen tullpåverkan' : Math.abs(c) < 0.5 ? 'Ingen i pågående försändelser' : `${c > 0 ? '+' : '−'}${money(Math.abs(c))}`)
const kind = (r: Regulation) => <Badge tone={r.simulated ? 'neutral' : 'navy'}>{r.simulated ? 'Simulerad' : 'Verklig ändring'}</Badge>

export function Regulations() {
  const s = useStore(), nav = useNavigate(), [cat, setCat] = useState(''), [q, setQ] = useState(''), [stat, setStat] = useState(''), [sub, setSub] = useState(false)
  const live = s.regs.filter((r) => r.live)
  const data = useMemo(() => new Map(live.map((r) => [r.id, impact(r, s.products, s.shipments, s.linesOf)])), [s.regs, s.products, s.shipments]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = live.filter((r) => (!cat || r.category === cat) && (!stat || r.status === stat) && (!q || `${r.title} ${r.id} ${r.codes.map(code).join(' ')} ${r.codes.join(' ')}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.published.localeCompare(a.published))
  const waiting = s.regs.some((r) => !r.live)
  return (
    <Page title="Regelbevakning" sub="Ändringar matchas mot varukod, ursprung och pågående försändelser." actions={<><Button icon={Bell} onClick={() => setSub(true)}>Notifieringar</Button>{waiting && <Button variant="primary" icon={Scale} onClick={s.publishRegulation}>Simulera en regeländring</Button>}</>}>
      <Notice className="mb-5">Poster märkta Simulerad är påhittade för demon. Demon är inte kopplad till någon officiell källa.</Notice>
      <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
        <Card pad={false} className="self-start max-lg:hidden"><ul className="p-2">{['', ...REG_CATEGORIES].map((c) => { const n = live.filter((r) => !c || r.category === c).length; return <li key={c}><button type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={cls('flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left transition-colors', cat === c ? 'bg-cobalt-50 font-medium text-cobalt-700' : 'text-ink-2 hover:bg-canvas')}>{c || 'Alla kategorier'}<span className="tnum text-xs text-ink-3">{n}</span></button></li> })}</ul></Card>
        <div className="min-w-0"><div className="mb-3 flex flex-wrap gap-2"><SearchInput value={q} onChange={setQ} placeholder="Sök rubrik eller varukod" className="w-full sm:w-72" /><Select aria-label="Kategori" className="w-full sm:w-56 lg:hidden" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Alla kategorier</option>{REG_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select><Select aria-label="Filtrera på status" value={stat} onChange={(e) => setStat(e.target.value)} className="w-40"><option value="">Alla statusar</option><option>Ny</option><option>Pågår</option><option>Hanterad</option></Select></div>
          <ul className="space-y-3">{rows.map((r) => { const d = data.get(r.id)!, days = daysBetween(DEMO_TODAY, r.effective), unknown = r.id === 'REG-130'
            return <li key={r.id}><Card pad={false} className={cls('transition-colors hover:border-cobalt-200', r.published === DEMO_TODAY && 'border-cobalt-200')}><button type="button" onClick={() => nav(`/regelbevakning/${r.id}`)} className="block w-full px-5 py-4 text-left">
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3"><Badge tone={tone(r.status)}>{r.status}</Badge>{kind(r)}<span>{r.category}</span><span className="ml-auto tnum">Publicerad {date(r.published)}</span></span><span className="mt-2 block text-[15px] font-semibold">{r.title}</span><span className="mt-0.5 block max-w-[80ch] text-ink-2">{r.action}</span>
              <span className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] md:grid-cols-5">{([['Börjar gälla', `${date(r.effective)}${days > 0 ? `, om ${days} dagar` : ''}`], ['Länder och koder', `${r.countries.map((c) => (c.length === 2 && c !== 'EU' ? country(c) : c)).join(', ')}${r.codes.length ? `. ${r.codes.map(code).join(', ')}` : ''}`], ['Produkter', unknown ? 'Okänt' : num(d.hit.length)], ['Försändelser', unknown ? 'Okänt' : num(d.ships.length)], ['Ekonomisk påverkan', costText(d.cost, unknown)]] as const).map(([k, v]) => <span key={k}><span className="block text-xs text-ink-3">{k}</span><span className="tnum">{v}</span></span>)}</span></button></Card></li> })}</ul>
          {!rows.length && <Card><Empty icon={Scale} title="Inga ändringar i urvalet" /></Card>}</div>
      </div>
      {sub && <Subscriptions onClose={() => setSub(false)} />}
    </Page>
  )
}
function Subscriptions({ onClose }: { onClose: () => void }) {
  const s = useStore()
  return <Modal open onClose={onClose} title="Notifieringar om regeländringar" sub="Du får en notis i ClearPort när en ändring i kategorin berör er." footer={<Button variant="primary" onClick={onClose}>Klar</Button>}><div className="divide-y divide-line-2">{REG_CATEGORIES.map((c) => <Switch key={c} label={c} checked={s.settings.subscriptions.includes(c)} onChange={(v) => s.updateSettings((x) => ({ ...x, subscriptions: v ? [...x.subscriptions, c] : x.subscriptions.filter((y) => y !== c) }), `Notifieringar: ${c}`, v ? 'Av' : 'På', v ? 'På' : 'Av')} />)}</div></Modal>
}
export function RegulationDetail() {
  const { id = '' } = useParams(), s = useStore(), nav = useNavigate(), r = s.regs.find((x) => x.id === id && x.live)
  const [sel, setSel] = useState<Set<string>>(new Set()), [ask, setAsk] = useState(false), [who, setWho] = useState(false), [user, setUser] = useState('U2')
  const d = useMemo(() => (r ? impact(r, s.products, s.shipments, s.linesOf) : null), [r, s.products, s.shipments]) // eslint-disable-line react-hooks/exhaustive-deps
  // Efter omklassificering har produkten den nya koden. Den visas kvar så att resultatet går att följa.
  const rows = useMemo(() => { if (!r || !d) return []; const done = r.remap ? s.products.filter((p) => p.code === r.remap!.to && r.remap!.to.length === 10 && !d.hit.some((h) => h.id === p.id)) : []; return [...d.hit, ...done] }, [r, d, s.products])
  const pending = r?.remap ? rows.filter((p) => p.code !== r.remap!.to) : [], key = pending.map((p) => p.id).join()
  useEffect(() => setSel(new Set(key ? key.split(',') : [])), [key])
  if (!r || !d) return <Page title="Regeländringen finns inte"><Card><Empty icon={Scale} title={`${id} hittades inte`}><Link to="/regelbevakning" className="font-medium text-cobalt-700 hover:underline">Tillbaka till regelbevakning</Link></Empty></Card></Page>
  const ready = pending.filter((p) => sel.has(p.id) && p.suggested), unsynced = r.remap ? rows.filter((p) => p.code === r.remap!.to && p.status === 'Verifierad' && !p.erpSynced) : []
  const sub = s.settings.subscriptions.includes(r.category), unknown = r.id === 'REG-130'
  return (
    <Page crumb={<nav aria-label="Brödsmulor" className="mb-2 text-[13px] text-ink-3"><Link to="/regelbevakning" className="hover:text-ink hover:underline">Regelbevakning</Link> / {id}</nav>} title={r.title} sub={r.summary}
      actions={<><Button icon={sub ? BellOff : Bell} onClick={() => s.updateSettings((x) => ({ ...x, subscriptions: sub ? x.subscriptions.filter((y) => y !== r.category) : [...x.subscriptions, r.category] }), `Notifieringar: ${r.category}`, sub ? 'På' : 'Av', sub ? 'Av' : 'På')}>{sub ? 'Sluta bevaka' : 'Bevaka kategorin'}</Button><Button icon={UserPlus} onClick={() => setWho(true)}>Tilldela</Button>{unsynced.length > 0 && <Button variant="primary" icon={UploadCloud} onClick={() => s.syncProducts(unsynced.map((p) => p.id))}>Synkronisera {unsynced.length} till ERP</Button>}{!r.remap && r.status !== 'Hanterad' && <Button variant="primary" icon={Check} onClick={() => { if (!s.guard('godkänna')) return; useStore.setState({ regs: s.regs.map((x) => (x.id === id ? { ...x, status: 'Hanterad' } : x)) }); s.log({ area: 'Regelbevakning', action: 'Regeländring granskad', object: `${id} ${r.title}`, link: `/regelbevakning/${id}`, before: r.status, after: 'Hanterad', decision: 'Granskad av människa' }); s.toast('Ändringen är markerad som hanterad.') }}>Markera som hanterad</Button>}</>}>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-5">
          <Card pad={false} title={unknown ? 'Berörda produkter' : `${num(rows.length)} berörda produkter`} action={ready.length > 0 && <div className="flex flex-wrap gap-2"><Button size="sm" variant="primary" icon={Check} onClick={() => setAsk(true)}>Godkänn omklassificering ({ready.length})</Button></div>}>
            {unknown ? <Empty icon={Scale} title="Antalet är okänt">Demon har inte jämfört registret med KN 2027. Det är en verklig ändring som behöver stämmas av mot den nya nomenklaturen.</Empty> : rows.length ? <><div className="max-h-[560px] overflow-y-auto border-t border-line scroll-thin"><Table><thead><tr>{pending.length > 0 && <Th><Checkbox hideLabel label="Markera alla" checked={sel.size === pending.length} indeterminate={sel.size > 0 && sel.size < pending.length} onChange={(v) => setSel(new Set(v ? pending.map((p) => p.id) : []))} /></Th>}<Th>Produkt</Th><Th>Ursprung</Th><Th>Nuvarande kod</Th>{r.remap && <Th>Föreslagen kod</Th>}<Th>Tullsats</Th>{!r.remap && <Th>Status</Th>}<Th><span className="sr-only">Åtgärd</span></Th></tr></thead>
              <tbody>{rows.slice(0, 100).map((p) => <tr key={p.id}>{pending.length > 0 && <Td>{pending.includes(p) && <Checkbox hideLabel label={`Markera ${p.sku}`} checked={sel.has(p.id)} onChange={(v) => { const n = new Set(sel); if (v) n.add(p.id); else n.delete(p.id); setSel(n) }} />}</Td>}<Td><Link to={`/produkter?produkt=${p.id}`} className="flex items-center gap-2.5 hover:underline"><Thumb p={p} /><span className="min-w-36"><span className="block font-medium">{p.name}</span><span className="text-xs text-ink-3">{p.sku}</span></span></Link></Td><Td>{country(p.origin)}</Td><Td><Code c={p.code} /></Td>{r.remap && <Td>{p.code === r.remap.to ? <Badge tone="ok" icon={Check}>Uppdaterad</Badge> : <Code c={p.suggested ?? r.remap.to} className="font-medium text-cobalt-700" />}</Td>}<Td className="tnum whitespace-nowrap">{r.remap && p.code !== r.remap.to && tariff(r.remap.to)?.duty !== p.duty ? `${p.duty === null ? '' : `${duty(p.duty)} till `}${duty(tariff(r.remap.to)?.duty)}` : duty(p.duty)}</Td>{!r.remap && <Td><ProductBadge s={p.status} /></Td>}<Td>{p.code !== r.remap?.to && <Button size="sm" icon={ScanSearch} onClick={() => { s.classifyProduct(p); nav('/klassificering') }}>Klassificera om</Button>}</Td></tr>)}</tbody></Table></div>{rows.length > 100 && <p className="border-t border-line px-5 py-2.5 text-[13px] text-ink-3">De första 100 av {num(rows.length)} visas.</p>}</> : <Empty icon={Check} title="Inga produkter i registret berörs" />}
          </Card>
          {!unknown && <Card pad={false} title={`${d.ships.length} berörda pågående försändelser`}>{d.ships.length ? <ul className="max-h-80 divide-y divide-line-2 overflow-y-auto border-t border-line scroll-thin">{d.ships.map((x) => <li key={x.id}><Link to={`/forsandelser/${x.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 hover:bg-canvas"><span><span className="tnum font-medium">{x.id}</span><span className="ml-3 text-[13px] text-ink-3">{x.fromPlace} till {x.toPlace}, ankomst {date(x.eta)}{x.eta >= r.effective ? ' efter ikraftträdandet' : ''}</span></span><ShipBadge s={x.status} /></Link></li>)}</ul> : <Empty title="Inga pågående försändelser berörs" />}</Card>}
        </div>
        <Card title="Om ändringen" className="self-start"><div className="mb-4 flex gap-1.5"><Badge tone={tone(r.status)}>{r.status}</Badge>{kind(r)}</div>
          <Dl cols={1} rows={[['Kategori', r.category], ['Publicerad', date(r.published)], ['Börjar gälla', date(r.effective)], ['Berörda länder', r.countries.map((c) => (c.length === 2 && c !== 'EU' ? country(c) : c)).join(', ')], ['Berörda varukoder', r.codes.length ? r.codes.map(code).join(', ') : 'Hela nomenklaturen eller inte kodstyrt'], ...(r.remap ? [['Ny varukod', <Code key="c" c={r.remap.to} />] as [string, React.ReactNode]] : []), ['Ekonomisk påverkan', costText(d.cost, unknown)], ['Rekommenderad åtgärd', r.action], ['Tilldelad', s.settings.users.find((u) => u.id === r.assigneeId)?.name ?? 'Ingen'], ['Källa', r.url ? <a key="k" href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt-700 hover:underline">{r.source}<ExternalLink size={13} aria-hidden /></a> : r.source]]} />
          {r.dutyDelta !== undefined && <p className="mt-4 border-t border-line pt-3 text-[13px] text-ink-3">Påverkan = {money(d.value)} i varuvärde i berörda pågående försändelser × {r.dutyDelta > 0 ? '+' : '−'}{num1(Math.abs(r.dutyDelta))} procentenheter. Framtida order ingår inte.</p>}</Card>
      </div>
      <ConfirmModal open={ask} onClose={() => setAsk(false)} title={`Godkänn omklassificering av ${ready.length} produkter`} confirm="Godkänn internt" check={s.settings.rules.humanReview ? 'Jag har granskat produkterna och ansvarar för beslutet' : undefined} text={<p>Koden ändras från <span className="tnum font-medium text-ink">{code(r.remap?.from)}</span> till <span className="tnum font-medium text-ink">{code(r.remap?.to)}</span>. {r.simulated && 'Den nya koden är påhittad för demon. '}Pågående försändelser med produkterna behöver kontrolleras på nytt.</p>} onConfirm={() => s.approveRegulation(id, ready.map((p) => p.id))} />
      <Modal open={who} onClose={() => setWho(false)} title="Tilldela ansvarig" footer={<><Button onClick={() => setWho(false)}>Avbryt</Button><Button variant="primary" onClick={() => { if (s.guard('uppgifter')) { s.assignRegulation(id, user); setWho(false) } }}>Tilldela och skapa uppgift</Button></>}><Field label="Ansvarig">{(f) => <Select id={f} value={user} onChange={(e) => setUser(e.target.value)}>{s.settings.users.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.role.toLowerCase()}</option>)}</Select>}</Field></Modal>
    </Page>
  )
}
