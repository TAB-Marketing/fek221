import { Check, CircleAlert, FileSearch, FileText, LoaderCircle, Truck } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { DocType, FreightBooking, Product, Shipment } from '@/data/types'
import { activeDocs, missingDocs, requiredDocs } from '@/engine/documents'
import { activeBooking, bookingBlockers, bookingDrift, bookingRequest, formErrors, formFor, type FreightForm, goodsFrom, mayHaveBattery, MODE_DATE, termOf } from '@/engine/freight'
import { DEMO_TODAY } from '@/lib/date'
import { date, dateTime, num, num1 } from '@/lib/format'
import { freight } from '@/services/freight'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Checkbox, ConfirmModal, Dl, Field, Input, Notice, Select, Table, Td, Textarea, Th } from '@/ui'

/** Fraktbokningen för en försändelse: hinder, formulär eller gällande bokning. */
export function Freight({ x, products, onReview }: { x: Shipment; products: Product[]; onReview: () => void }) {
  const s = useStore(), list = s.bookings[x.id] ?? [], now = activeBooking(list), docs = s.docsOf(x.id)
  // docsOf bygger en ny lista varje gång, så beroendena är det som listan byggs ur.
  const blockers = useMemo(() => bookingBlockers(x, docs, products), [x, s.docs, s.products]) // eslint-disable-line react-hooks/exhaustive-deps
  const old = list.filter((b) => b.status === 'Avbokad')
  return (
    <div className="space-y-5" data-testid="frakt">
      {freight.simulated && <Notice title="Simulerad bokning">Ingen transportör är ansluten och inget skickas. En riktig bokning kräver avtal och API-nycklar hos transportören eller en samlingstjänst.</Notice>}
      {now ? <Booked b={now} x={x} drift={bookingDrift(now, x, docs)} waiting={missingDocs(requiredDocs(x), activeDocs(docs))} />
        : blockers.length ? <Card title="Frakten kan inte bokas ännu"><ul className="space-y-3">{blockers.map((b) => <li key={b.title} className="flex gap-2.5"><CircleAlert size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden /><div><p className="font-medium">{b.title}</p><p className="text-ink-2">{b.text}</p></div></li>)}</ul>{blockers.some((b) => b.review) && <Button className="mt-4" variant="primary" icon={FileSearch} onClick={onReview}>Öppna dokumentgranskningen</Button>}</Card>
          : <BookingForm key={list.length} x={x} products={products} last={old.at(-1)} />}
      {old.length > 0 && <Card title="Avbokade" pad={false}><Table><thead><tr><Th>Referens</Th><Th>Transportör</Th><Th>Bokad</Th><Th>Avbokad</Th></tr></thead><tbody>{[...old].reverse().map((b) => <tr key={b.ref}><Td className="tnum font-medium">{b.ref}</Td><Td>{b.carrier}</Td><Td>{dateTime(b.at)}, {b.by}</Td><Td>{b.cancelledAt ? dateTime(b.cancelledAt) : '–'}, {b.cancelledBy}</Td></tr>)}</tbody></Table></Card>}
    </div>
  )
}

function BookingForm({ x, products, last }: { x: Shipment; products: Product[]; last?: FreightBooking }) {
  const s = useStore(), docs = s.docsOf(x.id), g = goodsFrom(docs), term = termOf(x, docs), carriers = freight.carriers(x.mode)
  const [f, setF] = useState<FreightForm>(() => formFor(x, term, '', last?.request)), [tried, setTried] = useState(false), [ok, setOk] = useState(false), [busy, setBusy] = useState(false)
  const set = (p: Partial<FreightForm>) => { setF((o) => ({ ...o, ...p })); setOk(false) }
  const all = formErrors(f, x, carriers.map((c) => c.id)), err = tried ? all : f.dangerous === 'ja' ? { dangerous: all.dangerous } : {}, battery = mayHaveBattery(products), can = s.can('försändelser')
  const send = async () => {
    setTried(true)
    if (Object.keys(all).length || !ok) return
    setBusy(true)
    if (!(await s.bookFreight(x.id, f))) setBusy(false)
  }
  const req = bookingRequest(x, docs, f)
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
      <Card title="Boka frakt" sub="Fyll i det som dokumenten inte innehåller.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Transportör" error={err.carrierId} hint={`Alternativ för ${x.mode.toLowerCase()} i demon`}>{(id) => <Select id={id} value={f.carrierId} onChange={(e) => set({ carrierId: e.target.value })}><option value="">Välj transportör</option>{carriers.map((c) => <option key={c.id} value={c.id}>{c.name}{freight.simulated ? ' (simulerad)' : ''}</option>)}</Select>}</Field>
          <Field label={MODE_DATE[x.mode]} error={err.date} hint={`Beräknad avgång: ${date(x.etd)}`}>{(id) => <Input id={id} type="date" min={DEMO_TODAY} max={x.etd >= DEMO_TODAY ? x.etd : undefined} value={f.date} onChange={(e) => set({ date: e.target.value })} />}</Field>
          <Field label="Hämtas" error={err.pickup} hint={term === 'FOB' ? 'Vid FOB levererar säljaren varorna ombord i hamnen.' : 'Påhittad demoadress'}>{(id) => <Input id={id} value={f.pickup} onChange={(e) => set({ pickup: e.target.value })} />}</Field>
          <Field label="Lämnas" error={err.delivery} hint="Påhittad demoadress">{(id) => <Input id={id} value={f.delivery} onChange={(e) => set({ delivery: e.target.value })} />}</Field>
          <Field label="Volym, m³" error={err.volume} hint="Står inte i dokumenten. Transportören behöver den för att planera lasten.">{(id) => <Input id={id} inputMode="decimal" value={f.volume} onChange={(e) => set({ volume: e.target.value })} />}</Field>
          <Field label="Innehåller sändningen farligt gods?" error={err.dangerous} hint={battery.length ? `Kontrollera ${battery.map((p) => p.sku).join(', ')}. Varor med litiumbatterier kan räknas som farligt gods.` : undefined}>{(id) => <Select id={id} value={f.dangerous} onChange={(e) => set({ dangerous: e.target.value as FreightForm['dangerous'] })}><option value="">Välj</option><option value="nej">Nej</option><option value="ja">Ja</option></Select>}</Field>
          <Field label="Meddelande till transportören, valfritt" className="sm:col-span-2">{(id) => <Textarea id={id} rows={2} maxLength={300} value={f.note} onChange={(e) => set({ note: e.target.value })} />}</Field>
        </div>
        <div className="mt-5 border-t border-line pt-4"><Checkbox checked={ok} onChange={setOk} label="Uppgifterna stämmer och jag har rätt att boka" />
          {tried && !ok && <p role="alert" className="mt-1 text-xs text-err">Bekräfta uppgifterna innan du bokar.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3"><Button variant="primary" icon={busy ? LoaderCircle : Truck} disabled={busy || !can} onClick={() => void send()}>{busy ? 'Bokar' : freight.simulated ? 'Boka frakt (simulerat)' : 'Boka frakt'}</Button>{!can && <p className="text-[13px] text-ink-3">Din roll får inte boka frakt. Byt användare uppe till höger.</p>}</div></div>
      </Card>
      <div className="min-w-0 space-y-5"><Card title="Hämtat från dokumenten" sub="Ändras i dokumenten, inte här."><Goods g={g} /><Dl cols={1} rows={[['Avsändare', req.sender.name], ['Mottagare', req.receiver.name], ['Sträcka', `${x.fromPlace} till ${x.toPlace}, ${x.mode.toLowerCase()}`], ['Leveransvillkor', term]]} /></Card>
        <p className="px-1 text-[13px] text-ink-3">Inget fraktpris visas. I en skarp version kommer priset från ert eget avtal med transportören.</p></div>
    </div>
  )
}
const Goods = ({ g }: { g: FreightBooking['request']['goods'] }) => <div className="mb-3"><Dl cols={2} rows={[['Kollin', `${num(g.packages)} ${g.packageType === 'pallets' ? 'pallar' : g.packageType === 'cartons' ? 'kartonger' : 'kollin'}`], ['Bruttovikt', `${Number.isInteger(g.grossKg) ? num(g.grossKg) : num1(g.grossKg)} kg`], ['Varukod', g.hsCodes.join(', ')], ['Dokument', <span key="d" className="inline-flex items-start gap-1.5"><FileText size={14} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />{[g.invoiceNo, g.packingListNo].filter(Boolean).join(', ')}</span>]]} /><div className="mt-3"><Dl cols={1} rows={[['Varubeskrivning', g.description]]} /></div></div>

function Booked({ b, x, drift, waiting }: { b: FreightBooking; x: Shipment; waiting: DocType[]; drift: ReturnType<typeof bookingDrift> }) {
  const s = useStore(), [ask, setAsk] = useState(false), r = b.request, gone = x.status === 'Under transport' || x.status === 'Levererad'
  return (
    <>
      {drift.length > 0 && <Notice tone="warn" title="Dokumenten har ändrats sedan bokningen">{drift.map((d) => `${d.label}: ${d.booked} är bokat, dokumenten anger ${d.now}`).join('. ')}.{!gone && ' Avboka och boka om med de nya uppgifterna.'}</Notice>}
      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        <Card title={<span className="flex flex-wrap items-center gap-2.5"><span className="tnum">{b.ref}</span><Badge tone="ok" icon={Check}>{b.simulated ? 'Bokad (simulerat)' : 'Bokad'}</Badge></span>} sub={`${b.carrier}. Bokad ${dateTime(b.at)} av ${b.by}`} action={!gone && <Button size="sm" variant="danger" onClick={() => setAsk(true)}>Avboka</Button>}>
          <Dl cols={2} rows={[[MODE_DATE[r.mode], date(r.date)], ['Transportsätt', r.mode], ['Avsändare', r.sender.name], ['Mottagare', r.receiver.name], ['Hämtas', r.sender.address], ['Lämnas', r.receiver.address], ['Volym', `${String(r.volumeM3).replace('.', ',')} m³`], ['Farligt gods', r.dangerousGoods ? 'Ja' : 'Nej'], ['Leveransvillkor', r.incoterm], ['Meddelande', r.note]]} />
          {(waiting.includes('bl') || waiting.includes('cmr')) && <p className="mt-4 text-[13px] text-ink-3">{waiting.includes('bl') ? 'Konossementet utfärdas av rederiet eller speditören när godset är lastat. Ladda upp det i dokumentgranskningen då.' : 'CMR-fraktsedeln undertecknas när godset lämnas över. Ladda upp den i dokumentgranskningen då.'}</p>}
        </Card>
        <Card title="Gods" sub="Samma uppgifter som i dokumenten när frakten bokades" className="self-start"><Goods g={r.goods} /></Card>
      </div>
      <Card><details><summary className="cursor-pointer font-medium">Visa vad som skulle skickas till transportören</summary><p className="mt-2 max-w-[75ch] text-[13px] text-ink-2">ClearPorts eget format. En koppling till en transportör översätter det till transportörens fält.</p><pre tabIndex={0} aria-label="Bokningsdata" className="mt-3 max-h-96 overflow-auto rounded-lg border border-line bg-canvas p-3 text-xs scroll-thin">{JSON.stringify(r, null, 2)}</pre></details></Card>
      <ConfirmModal open={ask} onClose={() => setAsk(false)} danger title={`Avboka ${b.ref}`} confirm="Avboka frakten" text={<p>Bokningen hos {b.carrier} tas bort och du kan boka på nytt. {b.simulated && 'Det här är simulerat. En riktig avbokning kan kosta pengar.'}</p>} onConfirm={() => void s.cancelFreight(x.id)} />
    </>
  )
}
