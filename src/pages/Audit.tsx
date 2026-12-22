import { Bot, Download, History, UserRound } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AuditEntry } from '@/data/types'
import { addDays, DEMO_TODAY } from '@/lib/date'
import { download, toCsv } from '@/lib/files'
import { dateTime, num } from '@/lib/format'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Dl, Drawer, Empty, Page, Pager, rowProps, SearchInput, Select, Table, Td, Th } from '@/ui'

const AREAS: AuditEntry['area'][] = ['Klassificering', 'Dokument', 'Försändelse', 'Produkt', 'Regelbevakning', 'Integration', 'Uppgift', 'Inställning']
const auto = (a: AuditEntry) => /^(Automatisk|AI-analys)/.test(a.user)
export function Audit() {
  const s = useStore(), [q, setQ] = useState(''), dq = useDeferredValue(q), [area, setArea] = useState(''), [user, setUser] = useState(''), [days, setDays] = useState(''), [page, setPage] = useState(0), [size, setSize] = useState(25), [sel, setSel] = useState<AuditEntry | null>(null)
  useEffect(() => setPage(0), [dq, area, user, days, size])
  const rows = useMemo(() => { const t = dq.trim().toLowerCase(), from = days ? addDays(DEMO_TODAY, 1 - Number(days)) : ''; return s.audit.filter((a) => (!area || a.area === area) && (!user || a.user === user) && a.at >= from && (!t || [a.object, a.action, a.before, a.after, a.ai].some((x) => x?.toLowerCase().includes(t)))) }, [s.audit, dq, area, user, days])
  const exp = () => { download('clearport-historik.csv', toCsv(['Tidpunkt', 'Användare', 'Område', 'Åtgärd', 'Objekt', 'Tidigare värde', 'Nytt värde', 'AI-rekommendation', 'Manuellt beslut', 'Regelversion', 'Dokument'], rows.map((a) => [a.at, a.user, a.area, a.action, a.object, a.before ?? '', a.after ?? '', a.ai ?? '', a.decision ?? '', a.ruleVersion, a.docs?.join(', ') ?? ''])), 'text/csv;charset=utf-8'); s.toast(`${num(rows.length)} händelser är exporterade.`) }
  return (
    <Page title="Granskningshistorik" sub="Vem gjorde vad, när och utifrån vilken regelversion." actions={<Button icon={Download} onClick={exp}>Exportera CSV</Button>}>
      <Card pad={false}><div className="flex flex-wrap gap-2 border-b border-line px-4 py-3"><SearchInput value={q} onChange={setQ} placeholder="Sök objekt, åtgärd eller värde" className="w-full sm:w-72" /><Select aria-label="Filtrera på område" value={area} onChange={(e) => setArea(e.target.value)} className="w-44"><option value="">Alla områden</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</Select><Select aria-label="Filtrera på användare" value={user} onChange={(e) => setUser(e.target.value)} className="w-52"><option value="">Alla användare</option>{[...new Set(s.audit.map((a) => a.user))].sort().map((u) => <option key={u}>{u}</option>)}</Select><Select aria-label="Filtrera på tid" value={days} onChange={(e) => setDays(e.target.value)} className="w-40"><option value="">All tid</option><option value="1">I dag</option><option value="7">7 dagar</option><option value="30">30 dagar</option></Select></div>
        <Table><thead><tr><Th>Tidpunkt</Th><Th>Användare</Th><Th>Åtgärd</Th><Th>Objekt</Th><Th>Tidigare värde</Th><Th>Nytt värde</Th><Th>Beslut</Th></tr></thead><tbody>{rows.slice(page * size, (page + 1) * size).map((a) => <tr key={a.id} {...rowProps(() => setSel(a))}><Td className="tnum whitespace-nowrap">{dateTime(a.at)}</Td><Td><span className="inline-flex items-center gap-1.5 whitespace-nowrap">{auto(a) ? <Bot size={15} className="text-ink-3" aria-label="Automatisk" /> : <UserRound size={15} className="text-ink-3" aria-label="Person" />}{a.user}</span></Td><Td><span className="font-medium">{a.action}</span><span className="block text-xs text-ink-3">{a.area}</span></Td><Td className="max-w-64">{a.object}</Td><Td className="max-w-44 truncate text-ink-2">{a.before ?? '–'}</Td><Td className="max-w-44 truncate">{a.after ?? '–'}</Td><Td>{a.decision ? <Badge tone="ok">{a.decision.split(':')[0]}</Badge> : a.ai ? <Badge tone="info">AI-förslag</Badge> : '–'}</Td></tr>)}</tbody></Table>
        {!rows.length && <Empty icon={History} title="Inga händelser i urvalet" />}<Pager page={page} pages={Math.ceil(rows.length / size)} total={rows.length} size={size} onPage={setPage} onSize={setSize} /></Card>
      <Drawer open={!!sel} onClose={() => setSel(null)} title={sel?.action ?? ''}>{sel && <><Dl cols={1} rows={[['Tidpunkt', dateTime(sel.at)], ['Användare', sel.user], ['Område', sel.area], ['Objekt', sel.object], ['Tidigare värde', sel.before], ['Nytt värde', sel.after], ['AI-rekommendation', sel.ai], ['Manuellt beslut', sel.decision], ['Regelversion', sel.ruleVersion], ['Kopplade dokument', sel.docs?.join(', ')]]} />{sel.link && <Link to={sel.link} className="mt-5 inline-block font-medium text-cobalt-700 hover:underline">Öppna {sel.area.toLowerCase()}</Link>}</>}</Drawer>
    </Page>
  )
}
