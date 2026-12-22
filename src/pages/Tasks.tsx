import { CalendarDays, Check, ClipboardList, Link2, Plus, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Task } from '@/data/types'
import { addDays, DEMO_TODAY } from '@/lib/date'
import { cls, date } from '@/lib/format'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Dl, Drawer, Empty, Field, Input, Modal, Page, SearchInput, Select, Segmented, Table, Td, Textarea, Th, rowProps } from '@/ui'
import { Comments } from '@/ui/Comments'

export const taskLink = (t: Task) => (!t.ref ? null : t.ref.kind === 'product' ? `/produkter?produkt=${t.ref.id}` : t.ref.kind === 'shipment' ? `/forsandelser/${t.ref.id}` : `/regelbevakning/${t.ref.id}`)
const tone = (p: Task['priority']) => (p === 'Hög' ? 'err' : p === 'Normal' ? 'info' : 'neutral')
const useRefLabel = () => { const s = useStore(); return (t: Task) => (!t.ref ? null : t.ref.kind === 'product' ? s.product(t.ref.id)?.sku ?? 'Borttagen produkt' : t.ref.id) }

export function TaskModal({ onClose, preset }: { onClose: () => void; preset?: Task['ref'] }) {
  const s = useStore()
  const [f, setF] = useState({ title: '', description: '', assigneeId: 'U2', priority: 'Normal' as Task['priority'], due: addDays(DEMO_TODAY, 7), ref: preset ? (preset.kind === 'product' ? s.product(preset.id)?.sku ?? '' : preset.id) : '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const submit = () => {
    const e: Record<string, string> = {}, t = f.ref.trim().toUpperCase()
    if (!f.title.trim()) e.title = 'Ange en rubrik.'
    let ref: Task['ref']
    if (t) { const sh = s.shipment(t), p = s.products.find((x) => x.sku.toUpperCase() === t), r = s.regs.find((x) => x.id === t); ref = sh ? { kind: 'shipment', id: sh.id } : p ? { kind: 'product', id: p.id } : r ? { kind: 'regulation', id: r.id } : undefined; if (!ref) e.ref = 'Hittar inget med det numret. Ange artikelnummer eller försändelse-ID.' }
    setErr(e)
    if (Object.keys(e).length || !s.guard('uppgifter')) return
    s.addTask({ title: f.title.trim(), description: f.description.trim(), assigneeId: f.assigneeId, priority: f.priority, due: f.due, ref }); s.toast('Uppgiften är skapad.'); onClose()
  }
  return (
    <Modal open onClose={onClose} title="Ny uppgift" footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" onClick={submit}>Skapa uppgift</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Rubrik" error={err.title} className="sm:col-span-2">{(id) => <Input id={id} data-autofocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field><Field label="Beskrivning" className="sm:col-span-2">{(id) => <Textarea id={id} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <Field label="Ansvarig">{(id) => <Select id={id} value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>{s.settings.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field><Field label="Prioritet">{(id) => <Select id={id} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Task['priority'] })}><option>Låg</option><option>Normal</option><option>Hög</option></Select>}</Field>
        <Field label="Klar senast">{(id) => <Input id={id} type="date" min={DEMO_TODAY} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />}</Field><Field label="Koppla till" error={err.ref} hint="Artikelnummer, försändelse-ID eller regeländring. Valfritt.">{(id) => <Input id={id} value={f.ref} placeholder="CP-2026-0847" onChange={(e) => setF({ ...f, ref: e.target.value })} />}</Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}
export function Tasks() {
  const s = useStore(), refLabel = useRefLabel()
  const [view, setView] = useState<'open' | 'mine' | 'done'>('open'), [q, setQ] = useState(''), [who, setWho] = useState(''), [add, setAdd] = useState(false), [sel, setSel] = useState<string | null>(null)
  const rows = useMemo(() => s.tasks.filter((t) => (view === 'done' ? t.status === 'Löst' : t.status !== 'Löst') && (view !== 'mine' || t.assigneeId === s.userId) && (!who || t.assigneeId === who) && (!q || t.title.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.due.localeCompare(b.due) || (a.priority === 'Hög' ? -1 : 1)), [s.tasks, view, q, who, s.userId])
  const t = s.tasks.find((x) => x.id === sel), name = (id: string) => s.settings.users.find((u) => u.id === id)?.name
  const set = (id: string, status: Task['status']) => { if (s.guard('uppgifter')) { s.updateTask(id, { status }); s.toast(status === 'Löst' ? 'Uppgiften är markerad som löst.' : 'Uppgiften är uppdaterad.') } }
  return (
    <Page title="Uppgifter" sub="Ärenden som är skapade för hand eller av automatiska regler" actions={<Button variant="primary" icon={Plus} onClick={() => setAdd(true)}>Ny uppgift</Button>}>
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"><Segmented label="Visa uppgifter" value={view} onChange={setView} options={[{ id: 'open', label: 'Öppna' }, { id: 'mine', label: 'Mina' }, { id: 'done', label: 'Lösta' }]} /><SearchInput value={q} onChange={setQ} placeholder="Sök uppgift" className="w-full sm:w-64" /><Select aria-label="Filtrera på ansvarig" value={who} onChange={(e) => setWho(e.target.value)} className="w-52"><option value="">Alla ansvariga</option>{s.settings.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></div>
        {rows.length ? <Table><thead><tr><Th>Uppgift</Th><Th>Kopplad till</Th><Th>Ansvarig</Th><Th>Prioritet</Th><Th>Klar senast</Th><Th>Status</Th><Th><span className="sr-only">Åtgärd</span></Th></tr></thead><tbody>{rows.map((x) => <tr key={x.id} {...rowProps(() => setSel(x.id))}><Td className="max-w-96"><span className="font-medium">{x.title}</span>{x.auto && <span className="block text-xs text-ink-3">Skapad av automatisk regel</span>}</Td><Td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap">{taskLink(x) ? <Link className="font-medium text-cobalt-700 hover:underline" to={taskLink(x)!}>{refLabel(x)}</Link> : '–'}</Td><Td className="whitespace-nowrap">{name(x.assigneeId)}</Td><Td><Badge tone={tone(x.priority)}>{x.priority}</Badge></Td><Td className={cls('tnum whitespace-nowrap', x.status !== 'Löst' && x.due <= DEMO_TODAY && 'font-medium text-err')}>{x.due === DEMO_TODAY ? 'I dag' : date(x.due)}</Td><Td>{x.status}</Td><Td onClick={(e) => e.stopPropagation()}>{x.status === 'Löst' ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => set(x.id, 'Öppen')}>Öppna igen</Button> : <Button size="sm" icon={Check} onClick={() => set(x.id, 'Löst')}>Markera som löst</Button>}</Td></tr>)}</tbody></Table> : <Empty icon={ClipboardList} title={view === 'done' ? 'Inga lösta uppgifter i urvalet' : 'Inga öppna uppgifter i urvalet'} />}
      </Card>
      {add && <TaskModal onClose={() => setAdd(false)} />}
      {t && <Drawer open onClose={() => setSel(null)} title={t.title} footer={<>{t.status !== 'Löst' ? <Button variant="primary" icon={Check} onClick={() => set(t.id, 'Löst')}>Markera som löst</Button> : <Button icon={RotateCcw} onClick={() => set(t.id, 'Öppen')}>Öppna igen</Button>}{t.status === 'Öppen' && <Button onClick={() => set(t.id, 'Pågår')}>Börja arbeta</Button>}</>}>
        <div className="space-y-5"><p className="whitespace-pre-wrap">{t.description || 'Ingen beskrivning.'}</p><Dl rows={[['Status', t.status], ['Skapad', date(t.createdAt)], ['Kopplad till', taskLink(t) ? <Link className="inline-flex items-center gap-1 font-medium text-cobalt-700 hover:underline" to={taskLink(t)!}><Link2 size={14} aria-hidden />{refLabel(t)}</Link> : '–'], ['Klar senast', <span key="d" className="inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden />{date(t.due)}</span>]]} />
          <div className="grid gap-4 sm:grid-cols-3"><Field label="Ansvarig">{(id) => <Select id={id} value={t.assigneeId} onChange={(e) => s.guard('uppgifter') && s.updateTask(t.id, { assigneeId: e.target.value })}>{s.settings.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field><Field label="Prioritet">{(id) => <Select id={id} value={t.priority} onChange={(e) => s.guard('uppgifter') && s.updateTask(t.id, { priority: e.target.value as Task['priority'] })}><option>Låg</option><option>Normal</option><option>Hög</option></Select>}</Field><Field label="Klar senast">{(id) => <Input id={id} type="date" value={t.due} onChange={(e) => s.guard('uppgifter') && e.target.value && s.updateTask(t.id, { due: e.target.value })} />}</Field></div>
          <section><h3 className="mb-2 font-semibold">Kommentarer</h3><Comments id={t.id} /></section></div></Drawer>}
    </Page>
  )
}
