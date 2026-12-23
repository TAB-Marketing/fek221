import { zipSync } from 'fflate'
import { reveal } from '@/lib/scroll'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import { ArrowLeft, Check, ChevronRight, CircleAlert, CircleCheck, CircleHelp, Copy, Database, Download, Equal, FilePlus2, FilePen, FileSearch, FileText, LoaderCircle, MailQuestion, PencilLine, Play, Plus, RefreshCw, ShieldCheck, Trash2, TriangleAlert, Truck, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { Baseline, Check as CheckRow, DocLine, DocRecord, DocType, FieldKey, Finding, Product, Shipment, ShipmentStatus } from '@/data/types'
import { activeDocs, missingDocs, openIssues, refreshTotals, unsureCharge, shownLines, REQUESTABLE, isInstruction, requestable, requestFacts, requestFor, correctedVersion, creatable, createdDocs, DEMO_SHIPMENT, DOC, DOC_FIELDS, DOC_TYPES, docLines, docTitle, DRAFT_ONLY, emptyLine, FACT_GROUPS, factProblems, factsFor, FIELD, LINE_FIELDS, LINE_LABEL, locationOf, requiredDocs, rowColumns, totalsOf, unifyPlan, unifyValues, type FactLine, type Facts, type UnifyPlan } from '@/engine/documents'
import { activeBooking, bookingBlockers } from '@/engine/freight'
import { nowIso } from '@/lib/date'
import { pdfjs } from '@/lib/extract'
import { download } from '@/lib/files'
import { cls, dateTime, formNumber, num, parseNumber } from '@/lib/format'
import { plain } from '@/lib/tableRows'
import { documentPdf } from '@/lib/pdf'
import { reviewer } from '@/services/demo'
import { CUSTOM, REVIEW_STEPS, useStore } from '@/store/store'
import { party } from '@/data/parties'
import { COUNTRIES } from '@/data/nomenclature'
import { Badge, Button, Card, Checkbox, ConfirmModal, Empty, Field, IconButton, Input, Menu, MenuItem, Modal, Notice, Page, Progress, Select, ShipBadge, Table, Td, Th } from '@/ui'
import { Dropzone } from '@/ui/Dropzone'

const findingLabel = (n: number) => n === 0 ? '' : n === 1 ? ' · 1 avvikelse' : ` · ${n} avvikelser`

const st = () => useStore.getState()
const ACCEPT = '.pdf,.txt,image/*,application/pdf'
const docName = (d: DocRecord) => `${docTitle(d).sv} v${d.version}`

export function Documents() {
  const s = useStore(), r = s.review, nav = useNavigate()
  const [qs, setQs] = useSearchParams()
  const want = qs.get('forsandelse') ?? r.shipmentId
  useEffect(() => { const x = st(); if (x.review.shipmentId !== want && (want === CUSTOM || x.shipment(want))) x.openReview(want) }, [want])
  const id = r.shipmentId, ship = s.shipment(id), docs = s.docsOf(id), findings = s.findingsOf(id)
  const shown = r.phase === 'done' ? findings : []
  const [docId, setDocId] = useState<string | null>(null), [busy, setBusy] = useState(false), [draftFor, setDraftFor] = useState<Finding | null>(null), [resolve, setResolve] = useState<Finding | null>(null), [edit, setEdit] = useState<string | null>(null), [create, setCreate] = useState(false), [ask, setAsk] = useState<DocType | null>(null)
  const made = docs.some((d) => d.source === 'Skapad')
  const active = activeDocs(docs), sel = shown.find((f) => f.id === r.selected) ?? null
  const doc = docs.find((d) => d.id === docId) ?? active[0] ?? docs[0]
  // Ett valt fel öppnar det dokument som avviker
  useEffect(() => { const ref = sel?.refs.find((x) => x.deviates) ?? sel?.refs[0]; if (ref) setDocId(ref.docId) }, [sel?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (to: string) => { setDocId(null); setQs({ forsandelse: to }, { replace: true }) }
  const missing = ship ? missingDocs(requiredDocs(ship), active) : []
  // Utan försändelse finns inga krav att räkna ut. Finns faktura eller packlista går det ändå att begära det som andra utfärdar.
  const askable = !ship && active.some((d) => d.type === 'invoice' || d.type === 'packing') ? REQUESTABLE.filter((t) => !active.some((d) => d.type === t && !isInstruction(d))) : []
  const open = shown.filter((f) => f.state !== 'Åtgärdad'), demoFix = !!ship && docs.some((d) => d.source === 'Demo') && open.some((f) => f.fix.length > 0)
  // Före en ny granskning visas läget från den förra. Efter granskningen visas det nya.
  const known = ship?.reviewed || r.phase === 'done' ? findings : []
  const base = s.baselines[id] ?? known.map((f) => ({ id: f.id, title: f.title, severity: f.severity, label: '', before: [] }))
  const openNow = known.filter((f) => f.state !== 'Åtgärdad')
  const allDone = r.phase === 'done' && base.length > 0 && openNow.length === 0 && !docs.some((d) => d.state === 'Utkast')
  const canBook = r.phase === 'done' && !!ship && !activeBooking(s.bookings[id]) && !bookingBlockers(ship, docs, s.linesOf(ship)).length
  const drafts = docs.filter((d) => d.state === 'Utkast'), stale = r.phase === 'done' && docs.some((d) => d.state === 'Godkänt utkast' && d.createdAt > (ship?.runs.at(-1)?.at ?? ''))

  const upload = async (files: File[]) => {
    if (!s.guard('dokument')) return
    setBusy(true)
    const added: DocRecord[] = []
    let blank = 0
    for (const f of files) {
      if (f.size > 25_000_000) { s.toast(`${f.name} är större än 25 MB och hoppades över.`, 'fel'); continue }
      if (!/\.(pdf|txt|csv|png|jpe?g|webp)$/i.test(f.name) && !f.type.startsWith('image/')) { s.toast(`${f.name} har ett format som inte stöds. Använd PDF, bild eller text.`, 'fel'); continue }
      try {
        const x = await reviewer.extract(f), key = `${Date.now().toString(36)}-${added.length}`
        await idbSet(`file:${key}`, f).catch(() => {})
        const version = Math.max(0, ...[...docs, ...added].filter((d) => d.type === x.type).map((d) => d.version)) + 1
        if (!Object.keys(x.fields).length) blank++
        added.push({ id: `${id}-up-${key}`, shipmentId: id, type: x.type, fields: x.fields, boxes: x.boxes, version, state: 'Original', source: 'Uppladdad', createdAt: nowIso(), createdBy: s.userName(), fileKey: key, fileName: f.name, ...(x.lines ? { lines: x.lines } : {}), ...(x.reading ? { reading: x.reading } : {}), ...(x.draft ? { draftOnly: true } : {}) })
      } catch { s.toast(`${f.name} kunde inte läsas. Filen kan vara skadad eller lösenordsskyddad.`, 'fel') }
    }
    if (added.length) {
      s.addDocs(id, added); setDocId(added[0].id)
      s.log({ area: 'Dokument', action: 'Dokument uppladdade', object: ship ? id : 'Egna dokument', link: `/dokument?forsandelse=${id}`, after: `${added.length} dokument`, docs: added.map((d) => `${DOC[d.type].sv}: ${d.fileName}`) })
      if (blank) { const b = added.find((d) => !Object.keys(d.fields).length)!; setDocId(b.id); setEdit(b.id); s.toast(`${blank} dokument saknar läsbar text. Fyll i uppgifterna för hand.`, 'info') } else {
        const rows = added.reduce((a, d) => a + (d.lines?.length ?? 0), 0), unsure = added.filter((d) => d.reading?.issues.length).length
        s.toast(`${added.length} dokument${rows ? ` med ${rows} ${rows === 1 ? 'varurad' : 'varurader'}` : ''} är inlästa. ${unsure ? `${unsure} av dem har uppgifter som inte kunde läsas säkert.` : 'Kontrollera uppgifterna innan du granskar.'}`, unsure ? 'info' : undefined)
      }
    }
    setBusy(false)
  }
  const zip = async (which: 'original' | 'corrected') => {
    const base = docs.filter((d) => d.state === 'Original')
    const src = which === 'original' ? base : correctedVersion(base, findings, nowIso(), 'Leverantör')
    const files: Record<string, Uint8Array> = {}
    for (const d of src) files[`${DOC[d.type].short.toLowerCase()}-v${d.version}.pdf`] = new Uint8Array(await (await documentPdf(d)).arrayBuffer())
    download(`${id}-${which === 'original' ? 'original' : 'korrigerade'}.zip`, new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }))
  }
  const choices = useMemo(() => s.shipments.filter((x) => x.status !== 'Levererad' && x.status !== 'Under transport').sort((a, b) => Number(b.findings.length > 0) - Number(a.findings.length > 0) || a.id.localeCompare(b.id)), [s.shipments])

  return (
    <Page title="Dokumentgranskning" sub="Jämför dokumenten med varandra, med produktregistret och med grundläggande regler innan varorna skickas." actions={<>
      {canBook && <Button icon={Truck} onClick={() => nav(`/forsandelser/${id}?flik=frakt`)}>Boka frakt</Button>}
      {r.phase !== 'running' && docs.length > 0 && <Button icon={FileText} onClick={() => { pick(DEMO_SHIPMENT); s.loadDemoDocs() }}>Testa med exempeldokument</Button>}
      {r.phase !== 'running' && docs.length > 0 && <Button icon={FilePen} onClick={() => setCreate(true)}>{made ? 'Ändra uppgifterna' : 'Skapa dokumenten här'}</Button>}
      {docs.length > 0 && <Button variant="primary" icon={r.phase === 'done' ? RefreshCw : Play} disabled={!active.length || r.phase === 'running'} onClick={() => void s.runReview()}>{r.phase === 'done' ? 'Granska igen' : 'Granska dokumenten'}</Button>}</>}>
      <Card className="mb-5"><div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Field label="Försändelse" className="w-full sm:w-96">{(f) => <Select id={f} value={id} onChange={(e) => pick(e.target.value)}><option value={CUSTOM}>Egna dokument, utan försändelse</option>{ship && !choices.some((x) => x.id === id) && <option value={id}>{id}</option>}{choices.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.fromPlace} till {x.toPlace}{findingLabel(x.findings.filter((f2) => f2.state !== 'Åtgärdad').length)}</option>)}</Select>}</Field>
        {ship ? <><div className="pb-1.5"><p className="text-xs text-ink-3">Leverantör</p><p>{party(ship.supplierId).name}</p></div><div className="pb-1.5"><p className="text-xs text-ink-3">Varor</p><p className="tnum">{num(ship.lines.reduce((a, l) => a + l.qty, 0))} st, {ship.packages} kollin</p></div><div className="flex items-center gap-3 pb-1.5"><ShipBadge s={ship.status} /><Link to={`/forsandelser/${id}`} className="inline-flex min-h-6 items-center font-medium text-cobalt-700 hover:underline">Öppna försändelsen</Link></div></> : <p className="max-w-xl pb-1.5 text-[13px] text-ink-3">Dina filer läses i webbläsaren och skickas ingenstans. Artikelnummer som finns i registret jämförs med registret.</p>}
      </div></Card>

      {r.phase === 'running' && <Card className="mb-5 animate-rise" title="Granskningen pågår"><Progress value={((r.step + 1) / REVIEW_STEPS.length) * 100} label="Granskningens förlopp" /><ol className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-4" aria-live="polite">{REVIEW_STEPS.map((x, i) => <li key={x} className={cls('flex items-center gap-2 text-[13px]', i > r.step && 'text-ink-3', i === r.step && 'font-medium')}>{i < r.step ? <CircleCheck size={16} className="shrink-0 text-ok" aria-label="Klart" /> : i === r.step ? <LoaderCircle size={16} className="shrink-0 animate-spin text-cobalt-700" aria-label="Pågår" /> : <span className="size-4 shrink-0 rounded-full border border-line" aria-hidden />}{x}</li>)}</ol></Card>}
      {docs.length > 0 && r.phase !== 'running' && <Summary after={r.phase === 'done'} docs={active.length} base={base} open={openNow} checks={r.checks} missing={missing.length} status={ship?.status} run={ship?.runs.length ?? 0} />}
      {allDone && <Outcome base={base} findings={findings} ship={ship} onApprove={() => s.approveShipment(id)} />}
      {stale && <Notice tone="warn" className="mb-5" title="Resultatet är inte uppdaterat"><span className="flex flex-wrap items-center gap-3">Ett rättelseutkast har godkänts efter den senaste granskningen.<Button size="sm" variant="primary" icon={RefreshCw} onClick={() => void s.runReview()}>Kör ny granskning</Button></span></Notice>}

      {!docs.length && <div className="mx-auto max-w-2xl" data-testid="dokument-start"><Card><div className="text-center"><h2 className="text-base font-semibold">Börja med att lägga in dokumenten</h2><p className="mx-auto mt-1 max-w-md text-ink-2">Faktura, packlista, transportdokument och produktblad jämförs med varandra och med produktregistret.</p></div><div className="mt-4"><Dropzone multiple busy={busy} accept={ACCEPT} onFiles={(f) => void upload(f)} title="Släpp dokumenten här eller välj från datorn" sub="PDF, bild eller text. Flera åt gången. Filerna stannar i webbläsaren." /></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-4 py-3" data-testid="skapa-start"><p className="min-w-0 flex-1 text-[13px] text-ink-2"><span className="block text-sm font-medium text-ink">Har du inga dokument ännu?</span>Ange uppgifterna en gång, så skapas dokumenten med samma uppgifter i alla.</p><Button variant="primary" icon={FilePen} onClick={() => setCreate(true)}>Skapa dokumenten här</Button></div><p className="mt-4 text-center text-[13px] text-ink-3">Vill du bara prova? <button type="button" className="inline-flex min-h-6 items-center font-medium text-cobalt-700 hover:underline" onClick={() => { pick(DEMO_SHIPMENT); s.loadDemoDocs() }}>Testa med exempeldokument</button></p></Card></div>}
      {docs.length > 0 && <div className="grid gap-5 xl:grid-cols-[250px_minmax(0,1fr)_380px]">
        <Card title="Dokument" pad={false} className="self-start">
          <ul className="px-2 pb-2">
            {docs.map((d) => { const bad = open.some((f) => f.refs.some((x) => x.docId === d.id && x.deviates)), old = !active.includes(d) && d.state !== 'Utkast'
              return <li key={d.id} className="group flex items-center"><button type="button" aria-pressed={doc?.id === d.id} onClick={() => setDocId(d.id)} className={cls('flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors', doc?.id === d.id ? 'bg-cobalt-50' : 'hover:bg-canvas', old && 'opacity-65')}><FileText size={16} className={cls('mt-0.5 shrink-0', bad ? 'text-err' : 'text-ink-3')} aria-hidden /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{docTitle(d).sv}</span><span className="block truncate text-xs text-ink-3">Version {d.version} · {old ? 'Ersatt' : d.state}{d.fileName ? ` · ${d.fileName}` : ''}</span></span>{sel?.refs.some((x) => x.docId === d.id) ? <span className="mt-0.5 shrink-0 rounded bg-cobalt-600 px-1.5 text-xs leading-[18px] font-medium text-on-accent">Berörs</span> : bad && <CircleAlert size={15} className="mt-0.5 shrink-0 text-err" aria-label="Har avvikelser" />}</button>{d.source === 'Uppladdad' && <IconButton label={`Ta bort ${d.fileName}`} icon={Trash2} onClick={() => { if (s.guard('dokument')) { s.removeDoc(id, d.id); s.toast('Dokumentet är borttaget.') } }} />}</li> })}
            {missing.map((t) => <li key={t} className="flex items-start gap-2.5 px-3 py-2 text-ink-2"><FilePlus2 size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden /><span className="min-w-0 flex-1">{DOC[t].sv}<span className="block text-xs text-warn">{active.some((d) => d.type === t) ? 'Utfärdat dokument saknas' : requestable(t) ? 'Utfärdas av någon annan' : 'Saknas'}</span>{requestable(t) && <Button size="sm" className="mt-1.5" icon={MailQuestion} onClick={() => setAsk(t)} data-testid={`begar-${t}`}>Begär dokumentet</Button>}</span></li>)}
            {askable.map((t) => <li key={t} className="flex items-start gap-2.5 px-3 py-2 text-ink-2"><FilePlus2 size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden /><span className="min-w-0 flex-1">{DOC[t].sv}<span className="block text-xs text-ink-3">Utfärdas av någon annan</span><Button size="sm" className="mt-1.5" icon={MailQuestion} onClick={() => setAsk(t)} data-testid={`begar-${t}`}>Begär dokumentet</Button></span></li>)}
          </ul>
          <div className="border-t border-line p-3"><Dropzone compact multiple busy={busy} accept={ACCEPT} onFiles={(f) => void upload(f)} title="Ladda upp dokument" sub="PDF, bild eller text. Flera åt gången." />
            {docs.some((d) => d.source === 'Demo') && <div className="mt-2 flex flex-col items-start gap-0.5"><Button size="sm" variant="ghost" icon={Download} onClick={() => void zip('original')}>Original som PDF (zip)</Button>{demoFix && <Button size="sm" variant="ghost" icon={Download} onClick={() => void zip('corrected')}>Rättade som PDF (zip)</Button>}</div>}</div>
        </Card>

        <div className="min-w-0 space-y-5">{sel && sel.refs.length > 0 && <Compare f={sel} docs={docs} current={doc?.id} onShow={setDocId} onUnify={sel.state !== 'Åtgärdad' && unifyPlan(sel) ? () => setDraftFor(sel) : undefined} />}{doc ? <Viewer key={doc.id} d={doc} active={active.includes(doc)} findings={open} selected={sel} onEdit={() => setEdit(doc.id)} /> : <Card><Empty icon={Upload} title="Inga dokument ännu"><p>Ladda upp fakturan, packlistan och övriga handlingar, eller prova exemplet med 500 kontorsstolar.</p><Button className="mt-4" icon={FileText} onClick={() => { pick(DEMO_SHIPMENT); s.loadDemoDocs() }}>Testa med exempeldokument</Button></Empty></Card>}</div>

        <div className="min-w-0 space-y-5">
          {drafts.length > 0 && <Card title="Utkast att godkänna"><ul className="space-y-3">{drafts.map((d) => <li key={d.id}><p className="font-medium">{docName(d)}</p><p className="text-[13px] text-ink-3">{d.note}. {d.createdBy}, {dateTime(d.createdAt)}</p><div className="mt-2 flex gap-2"><Button size="sm" variant="primary" icon={Check} onClick={() => s.approveDraft(id, d.id)}>Godkänn utkast</Button><Button size="sm" onClick={() => setDocId(d.id)}>Visa</Button></div></li>)}</ul></Card>}
          {sel ? <FindingDetail f={sel} docs={docs} ship={id} onBack={() => s.setReview({ selected: null })} onShow={setDocId} onDraft={() => setDraftFor(sel)} onResolve={() => setResolve(sel)} />
            : <Card title={r.phase === 'done' ? (open.length ? `${open.length} ${open.length === 1 ? 'avvikelse' : 'avvikelser'}` : 'Avvikelser') : 'Resultat'} pad={false} action={demoFix && <Button size="sm" onClick={() => s.loadCorrected()}>Läs in korrigerad version</Button>}>
              {r.phase !== 'done' ? <Empty icon={FileSearch} title={r.phase === 'running' ? 'Resultatet visas strax' : 'Ännu inte granskat'}>{r.phase === 'idle' && <><p>{r.previous !== null ? `Den förra granskningen hittade ${r.previous} avvikelser. Granska igen för att se om de är åtgärdade.` : 'Granska dokumenten för att se avvikelser mellan dem.'}</p><Button className="mt-4" variant="accent" icon={Play} disabled={!active.length} onClick={() => void s.runReview()}>Starta granskningen</Button></>}</Empty>
                : shown.length ? <ul className="divide-y divide-line-2 border-t border-line">{shown.map((f) => <li key={f.id}><button type="button" onClick={() => s.setReview({ selected: f.id })} className="flex w-full items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-canvas">{f.state === 'Åtgärdad' ? <CircleCheck size={17} className="mt-0.5 shrink-0 text-ok" aria-hidden /> : f.severity === 'Kritiskt fel' ? <CircleAlert size={17} className="mt-0.5 shrink-0 text-err" aria-hidden /> : <TriangleAlert size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden />}<span className="min-w-0 flex-1"><span className={cls('block font-medium', f.state === 'Åtgärdad' && 'text-ink-3 line-through')}>{f.title}</span><span className="block text-[13px] text-ink-3">{f.severity}{f.state !== 'Öppen' ? ` · ${f.state}` : ''}</span></span><ChevronRight size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden /></button></li>)}</ul>
                  : <div className="px-5 py-6"><p className="flex items-center gap-2 font-medium text-ok"><ShieldCheck size={18} aria-hidden />Inga avvikelser hittades</p><p className="mt-1 text-[13px] text-ink-2">Det betyder att de kontrollerade uppgifterna stämmer överens. Det garanterar inte att myndigheter godkänner handlingarna.</p>{ship && !allDone && ship.status === 'Klar för intern granskning' && <Button variant="primary" className="mt-4" icon={Check} onClick={() => s.approveShipment(id)}>Godkänn försändelsen internt</Button>}</div>}
            </Card>}
        </div>
      </div>}

      {r.phase === 'done' && r.checks.length > 0 && <Matrix checks={r.checks} types={active.map((d) => d.type)} findings={shown} onPick={(f) => { s.setReview({ selected: f.id }); document.getElementById('innehall')?.scrollTo({ top: 0, behavior: 'smooth' }) }} />}
      {ask && <RequestModal type={ask} ship={ship} docs={docs} products={ship ? s.linesOf(ship) : []} onClose={() => setAsk(null)} onDone={(how) => { setAsk(null); s.log({ area: 'Dokument', action: `Begäran om ${DOC[ask].sv.toLowerCase()} förberedd`, object: ship?.id ?? 'Egna dokument', link: `/dokument?forsandelse=${id}`, after: how, decision: 'Godkänd av människa' }); s.toast(how === 'Kopierad' ? 'Texten är kopierad. Klistra in den i ditt mejl.' : 'Meddelandet öppnas i din e-post.') }} />}
      {create && <CreateModal ship={ship} docs={docs} products={ship ? s.linesOf(ship) : []} onClose={() => setCreate(false)} onCreate={(f, t) => { setCreate(false); setDocId(null); void s.createDocs(id, f, t) }} />}
      {draftFor && (unifyPlan(draftFor) ? <UnifyModal f={draftFor} plan={unifyPlan(draftFor)!} onClose={() => setDraftFor(null)} onDraft={(v) => { s.createDraft(id, draftFor, v); setDraftFor(null) }} onApply={(v) => { const f = draftFor; setDraftFor(null); void s.unifyField(id, f, v) }} /> : <DraftModal f={draftFor} docs={active} onClose={() => setDraftFor(null)} onSave={(v) => { s.createDraft(id, draftFor, v); setDraftFor(null) }} />)}
      <ConfirmModal open={!!resolve} onClose={() => setResolve(null)} title="Markera avvikelsen som genomförd" confirm="Markera som genomförd" check="Jag har kontrollerat att avvikelsen är hanterad" text={<p>{resolve?.title}. Dokumenten ändras inte. Vid nästa granskning kommer avvikelsen tillbaka om dokumenten fortfarande skiljer sig åt.</p>} onConfirm={() => { if (resolve && s.guard('dokument')) { s.setFinding(id, resolve.id, { state: 'Åtgärdad' }); s.toast('Avvikelsen är markerad som genomförd.') } }} />
      {edit && docs.some((d) => d.id === edit) && <EditFields d={docs.find((d) => d.id === edit)!} onClose={() => setEdit(null)} />}
    </Page>
  )
}

const statusTone = { 'Inte granskad': 'neutral', 'Inget kunde kontrolleras': 'warn', 'Ny granskning krävs': 'warn', 'Avvikelser att hantera': 'err', 'Klar för intern granskning': 'ok', 'Godkänd internt': 'ok' } as const
/** Samma fem mått före och efter en granskning, så att skillnaden syns direkt. */
function Summary({ after, docs, base, open, checks, missing, status, run }: { after: boolean; docs: number; base: Baseline[]; open: Finding[]; checks: CheckRow[]; missing: number; status?: ShipmentStatus; run: number }) {
  const reviewed = after || run > 0 || base.length > 0
  const fixed = Math.max(0, base.length - open.length), done = checks.filter((c) => c.status !== 'Ej kontrollerbar')
  const state: keyof typeof statusTone = !reviewed ? 'Inte granskad' : !after ? 'Ny granskning krävs' : open.length ? 'Avvikelser att hantera' : !done.length ? 'Inget kunde kontrolleras' : status === 'Godkänd internt' ? 'Godkänd internt' : 'Klar för intern granskning'
  const cells: [string, number | null, string?][] = [['Identifierade avvikelser', reviewed ? base.length : null], ['Kritiska avvikelser', reviewed ? base.filter((b) => b.severity === 'Kritiskt fel').length : null, 'text-err'], ['Rättade avvikelser', reviewed ? fixed : null, 'text-ok'], ['Kvarvarande avvikelser', reviewed ? open.length : null, 'text-err']]
  return (
    <section aria-label="Sammanfattning" data-testid="sammanfattning" data-state={state} className="mb-5 animate-rise overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-2.5"><h2 className="font-semibold">Sammanfattning</h2><Badge tone={after ? 'info' : 'neutral'}>{after ? (run > 1 ? `Efter granskning ${run}` : 'Efter granskningen') : reviewed ? 'Före ny granskning' : 'Före granskningen'}</Badge>
        <p className="text-[13px] text-ink-2">{after ? `${done.length} kontroller genomförda, ${done.filter((c) => c.status === 'Godkänd').length} utan anmärkning.${missing ? ` ${missing} dokument saknas.` : ''}` : reviewed ? 'Dokumenten har ändrats sedan den förra granskningen. Siffrorna gäller den förra.' : `${docs} dokument är inlästa och väntar på granskning.`}</p></div>
      <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 xl:grid-cols-5">{cells.map(([k, v, c]) => <div key={k} className="flex flex-col-reverse justify-end bg-surface px-5 py-3.5"><dt className="text-[13px] text-ink-2">{k}</dt><dd className={cls('tnum text-2xl leading-8 font-semibold', v === null ? 'text-ink-3' : v > 0 && c)}>{v ?? '–'}</dd></div>)}
        <div className="col-span-2 flex flex-col-reverse justify-end bg-surface px-5 py-3.5 sm:col-span-2 xl:col-span-1"><dt className="text-[13px] text-ink-2">Status för intern granskning</dt><dd className="flex h-8 items-center"><Badge tone={statusTone[state]}>{state}</Badge></dd></div></dl>
    </section>
  )
}
/** Resultatvyn när alla avvikelser är hanterade. Visar vad som stod före och vad som står efter. */
function Outcome({ base, findings, ship, onApprove }: { base: Baseline[]; findings: Finding[]; ship?: Shipment; onApprove: () => void }) {
  const marked = (b: Baseline) => findings.some((f) => f.id === b.id)
  const lines = (xs: { source: string; value: string; deviates?: boolean }[]) => xs.map((x, i) => <span key={i} className="block"><span className="text-ink-3">{x.source}: </span><span className={cls('tnum', x.deviates && 'font-medium text-err')}>{x.value}</span></span>)
  return (
    <div data-testid="resultat" className="mb-5 scroll-mt-5"><Card pad={false} className="animate-rise">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok"><ShieldCheck size={22} aria-hidden /></span>
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-base font-semibold">{ship?.status === 'Godkänd internt' ? 'Godkänd internt' : 'Klar för intern granskning'}</h2><p className="text-ink-2">{base.length === 1 ? 'Avvikelsen är hanterad' : `Alla ${base.length} avvikelser är hanterade`} och inga kvarstår. Det är ClearPorts egen kontroll. Ingen myndighet har granskat eller godkänt dokumenten.</p></div>
        {ship?.status === 'Klar för intern granskning' && <Button variant="primary" icon={Check} onClick={onApprove}>Godkänn försändelsen internt</Button>}</div>
      <Table><thead><tr><Th>Avvikelse</Th><Th>Före</Th><Th>Efter</Th><Th>Resultat</Th></tr></thead><tbody>{base.map((b) => <tr key={b.id}><Td className="min-w-44 py-2.5 align-top"><span className="font-medium">{b.title}</span><span className="block text-xs text-ink-3">{b.severity}</span></Td>
        <Td className="min-w-48 py-2.5 align-top text-[13px]">{b.before.length ? lines(b.before) : <span className="text-ink-3">Värdet sparades inte</span>}{b.registry && <span className="block"><span className="text-ink-3">Produktregistret: </span><span className="tnum">{b.registry}</span></span>}</Td>
        <Td className="min-w-48 py-2.5 align-top text-[13px]">{marked(b) ? <span className="text-ink-2">Dokumenten är oförändrade</span> : b.after?.length ? lines(b.after) : <span className="text-ink-3">–</span>}</Td>
        <Td className="py-2.5 align-top"><Badge tone="ok" icon={Check}>{marked(b) ? 'Markerad som genomförd' : 'Rättad'}</Badge></Td></tr>)}</tbody></Table>
    </Card></div>
  )
}
/** Visar samma uppgift i alla dokument som berörs av den valda avvikelsen, sida vid sida. */
function Compare({ f, docs, current, onShow, onUnify }: { f: Finding; docs: DocRecord[]; current?: string; onShow: (id: string) => void; onUnify?: () => void }) {
  return (
    <Card pad={false} className="animate-rise" title="Samma uppgift i alla berörda dokument" sub="Välj ett dokument för att se uppgiften markerad i sitt sammanhang." action={onUnify && <Button size="sm" variant="accent" icon={Equal} onClick={onUnify}>Gör lika i alla dokument</Button>}>
      <div className="overflow-hidden border-t border-line"><ul className="-mr-px -mb-px grid sm:grid-cols-2 2xl:grid-cols-3 [&>li]:border-r [&>li]:border-b [&>li]:border-line" data-testid="jamforelse">{f.refs.map((x, i) => { const d = docs.find((q) => q.id === x.docId)
        return <li key={i} className="bg-surface"><button type="button" disabled={!d} aria-pressed={current === x.docId} onClick={() => onShow(x.docId)} className={cls('flex h-full w-full flex-col px-4 py-3 text-left transition-colors', current === x.docId ? 'bg-cobalt-50' : 'hover:bg-canvas')}><span className="flex items-center gap-2 text-[13px] font-medium"><FileText size={15} className={x.deviates ? 'text-err' : 'text-ink-3'} aria-hidden />{DOC[x.type].sv}{d && <span className="font-normal text-ink-3">v{d.version}</span>}</span>
          <span className="mt-1 text-xs text-ink-3">{FIELD[x.field].sv}</span><span className={cls('tnum mt-0.5 line-clamp-2 self-start rounded px-1.5 py-0.5 text-[15px] font-semibold', x.deviates ? 'bg-err-bg text-err' : 'bg-canvas')}>{x.value || 'Saknas'}</span><span className="mt-1 text-xs text-ink-3">{x.location}{x.deviates ? ' · avviker' : ''}</span></button></li> })}
        {f.registry && <li className="flex flex-col bg-surface px-4 py-3"><span className="flex items-center gap-2 text-[13px] font-medium"><Database size={15} className="text-ink-3" aria-hidden />Produktregistret</span><span className="mt-1 text-xs text-ink-3">Jämförelsevärde</span><span className="tnum mt-0.5 self-start rounded bg-canvas px-1.5 py-0.5 text-[15px] font-semibold">{f.registry}</span></li>}</ul></div>
    </Card>
  )
}
function Matrix({ checks, types, findings, onPick }: { checks: CheckRow[]; types: DocType[]; findings: Finding[]; onPick: (f: Finding) => void }) {
  const cols = [...new Set(types)]
  const mark = { Godkänd: ['ok', Check], Fel: ['err', CircleAlert], Varning: ['warn', TriangleAlert], 'Ej kontrollerbar': ['neutral', CircleHelp] } as const
  return (
    <Card title="Jämförelsematris" sub="Välj en rad med avvikelse för att se detaljerna." pad={false} className="mt-5">
      <Table><thead><tr><Th>Kontroll</Th>{cols.map((t) => <Th key={t}>{DOC[t].short}</Th>)}<Th>Register</Th><Th>Resultat</Th></tr></thead>
        {(['Mellan dokument', 'Mot produktregistret', 'Mot regler'] as const).map((g) => { const rows = checks.filter((c) => c.group === g); if (!rows.length) return null
          return <tbody key={g}><tr><th scope="colgroup" colSpan={cols.length + 3} className="bg-canvas/60 px-5 py-1.5 text-left text-xs font-medium text-ink-3">{g}</th></tr>
            {rows.map((c) => { const f = c.finding ? findings.find((x) => x.code === c.finding && x.state !== 'Åtgärdad') ?? findings.find((x) => x.code === c.finding) : undefined, [tone, I] = mark[c.status]
              return <tr key={c.key} onClick={f ? () => onPick(f) : undefined} className={cls('transition-colors', f && 'cursor-pointer hover:bg-canvas')}><Td className="min-w-40 font-medium">{f ? <button type="button" className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); onPick(f) }}>{c.label}</button> : c.label}{c.note && <span className="block text-xs font-normal text-ink-3">{c.note}</span>}</Td>
                {cols.map((t) => { const v = c.values[t], dev = f?.refs.some((x) => x.type === t && x.deviates && (x.field as string) === c.key || (x.type === t && x.deviates && c.values[t] === x.value)); return <Td key={t} className={cls('max-w-56 min-w-28 py-2 align-top', dev && 'bg-err-bg font-medium text-err')}><span className="line-clamp-2" title={v}>{v || <span className="text-ink-3">–</span>}</span></Td> })}
                <Td className="max-w-56 py-2 align-top"><span className="line-clamp-2" title={c.registry}>{c.registry || <span className="text-ink-3">–</span>}</span></Td><Td><Badge tone={tone} icon={I}>{c.status}</Badge></Td></tr> })}</tbody> })}
      </Table>
    </Card>
  )
}
function FindingDetail({ f, docs, ship, onBack, onShow, onDraft, onResolve }: { f: Finding; docs: DocRecord[]; ship: string; onBack: () => void; onShow: (id: string) => void; onDraft: () => void; onResolve: () => void }) {
  const s = useStore()
  return (
    <Card pad={false} className="animate-rise">
      <div className="border-b border-line px-5 py-3"><button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1 text-[13px] text-ink-2 hover:text-ink"><ArrowLeft size={14} aria-hidden />Alla avvikelser</button><h2 className="text-base leading-6 font-semibold">{f.title}</h2><div className="mt-1.5 flex gap-1.5"><Badge tone={f.severity === 'Kritiskt fel' ? 'err' : 'warn'} icon={f.severity === 'Kritiskt fel' ? CircleAlert : TriangleAlert}>{f.severity}</Badge>{f.state !== 'Öppen' && <Badge tone={f.state === 'Åtgärdad' ? 'ok' : 'info'}>{f.state}</Badge>}</div></div>
      <div className="space-y-4 px-5 py-4">
        {f.points ? <ul className="list-disc space-y-1 pl-4">{f.points.map((x) => <li key={x}>{x}</li>)}</ul> : <p>{f.what}</p>}
        {f.refs.length > 0 && <div><h3 className="mb-1.5 text-[13px] font-medium">Uppgifter i dokumenten</h3><ul className="overflow-hidden rounded-lg border border-line">{f.refs.map((x, i) => <li key={i} className="border-t border-line-2 first:border-0"><button type="button" onClick={() => docs.some((d) => d.id === x.docId) && onShow(x.docId)} className={cls('w-full px-3 py-2 text-left transition-colors', x.deviates ? 'bg-err-bg hover:bg-err-bg/70' : 'hover:bg-canvas')}><span className="flex justify-between gap-3"><span className="font-medium">{DOC[x.type].sv}</span><span className={cls('tnum text-right', x.deviates && 'font-semibold text-err')}>{x.value || 'Saknas'}</span></span><span className="block text-xs text-ink-3">{FIELD[x.field].sv} · {x.location}{x.deviates ? ' · avviker' : ''}</span></button></li>)}{f.registry && <li className="border-t border-line-2 px-3 py-2"><span className="flex justify-between gap-3"><span className="font-medium">Produktregistret</span><span className="tnum text-right">{f.registry}</span></span></li>}</ul></div>}
        <div><h3 className="text-[13px] font-medium">Varför behöver det kontrolleras?</h3><p className="text-ink-2">{f.consequence}</p></div><div><h3 className="text-[13px] font-medium">Rekommenderad åtgärd</h3><p className="text-ink-2">{f.recommendation}</p></div>
      </div>
      {f.state !== 'Åtgärdad' && <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3"><Button size="sm" variant={f.fix.length ? 'secondary' : 'primary'} icon={MailQuestion} disabled={f.state === 'Komplettering begärd'} onClick={() => s.requestCompletion(ship, f)}>{f.state === 'Komplettering begärd' ? 'Komplettering begärd' : 'Begär komplettering'}</Button>{(f.fix.length > 0 || unifyPlan(f)) && <Button size="sm" variant="primary" icon={unifyPlan(f) ? Equal : PencilLine} onClick={onDraft}>{unifyPlan(f) ? 'Gör lika i alla dokument' : 'Rätta i utkast'}</Button>}<Button size="sm" icon={Check} onClick={onResolve}>Markera som genomförd</Button><Button size="sm" icon={RefreshCw} onClick={() => void s.runReview()}>Kör ny granskning</Button></div>}
    </Card>
  )
}
/** Skapa dokument: uppgifterna anges en gång, en rad per produkt, och varje dokument byggs ur samma källa. */
/** Färdigt meddelande till den som utfärdar dokumentet. Appen skickar inget, användaren kopierar eller öppnar sin e-post. */
function RequestModal({ type, ship, docs, products, onClose, onDone }: { type: DocType; ship?: Shipment; docs: DocRecord[]; products: Product[]; onClose: () => void; onDone: (how: 'Kopierad' | 'Öppnad i e-post') => void }) {
  const req = useMemo(() => requestFor(type, requestFacts(docs, ship, products), ship, activeDocs(docs).find((d) => d.type === 'invoice')?.fields.docNo), [type, docs, ship, products])
  const [subject, setSubject] = useState(req.subject), [body, setBody] = useState(req.body)
  const [failed, setFailed] = useState(false)
  // Begäran räknas som kopierad först när urklippet har tagit emot texten. Annars ligger den kvar för kopiering för hand.
  const copy = async () => { try { await navigator.clipboard.writeText(`${subject}\n\n${body}`) } catch { setFailed(true); return } onDone('Kopierad') }
  const mail = () => { window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; onDone('Öppnad i e-post') }
  return (
    <Modal open wide onClose={onClose} title={`Begär ${DOC[type].sv.toLowerCase()}`} sub={`Till: ${req.to}`} footer={<><Button onClick={onClose}>Stäng</Button><Button icon={Copy} onClick={() => void copy()}>Kopiera texten</Button><Button variant="primary" icon={MailQuestion} onClick={mail}>Öppna i e-post</Button></>}>
      <div className="space-y-4" data-testid="begaran">
        <Notice>{req.how} ClearPort skickar ingenting själv. Ladda upp dokumentet här när det kommer, så jämförs det med faktura och packlista.</Notice>
        <Field label="Ämne">{(fid) => <input id={fid} className="w-full rounded-lg border border-line bg-surface px-3 py-2" value={subject} onChange={(e) => setSubject(e.target.value)} />}</Field>
        <Field label="Meddelande" hint="Du kan ändra texten innan du kopierar den.">{(fid) => <textarea id={fid} rows={14} className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
        {failed && <div role="alert" data-testid="begaran-fel"><Notice tone="warn" title="Texten kunde inte kopieras">Webbläsaren gav inte åtkomst till urklipp. Markera texten i rutan och kopiera den själv, eller välj Öppna i e-post.</Notice></div>}
      </div>
    </Modal>
  )
}
function CreateModal({ ship, docs, products, onClose, onCreate }: { ship?: Shipment; docs: DocRecord[]; products: Product[]; onClose: () => void; onCreate: (facts: Facts, types: DocType[]) => void }) {
  const register = useStore((x) => x.products)
  const offered = useMemo(() => creatable(ship, docs), [ship, docs]), had = useMemo(() => createdDocs(docs).map((d) => d.type), [docs]), again = had.length > 0
  const [facts, setFacts] = useState<Facts>(() => factsFor(docs, ship, products))
  const [types, setTypes] = useState<DocType[]>(() => (had.length ? offered.filter((t) => had.includes(t)) : offered))
  const [tried, setTried] = useState(false)
  const need = new Set(types.flatMap((t) => DOC_FIELDS[t])), problems = factProblems(facts, types)
  const cols = (['article', 'description', 'hsCode', 'origin', 'quantity', 'unitPrice', 'netWeight'] as (keyof FactLine)[]).filter((k) => (k !== 'unitPrice' && k !== 'hsCode') || types.some((t) => LINE_FIELDS[t]?.includes(k)))
  const replaces = types.filter((t) => docs.some((d) => d.type === t && d.source !== 'Skapad'))
  const sums = totalsOf(docLines(facts), facts.fields.currency)
  const setLine = (i: number, k: keyof FactLine, v: string) => setFacts({ ...facts, lines: facts.lines.map((l, n) => {
    if (n !== i) return l
    const next = { ...l, [k]: v }
    // Ett artikelnummer som finns i registret fyller i det som saknas på raden
    const p = k === 'article' ? register.find((x) => x.sku.toUpperCase() === v.trim().toUpperCase()) : undefined
    return p ? { ...next, description: next.description || p.name, hsCode: next.hsCode || (p.code ?? ''), origin: next.origin || (p.origin ? COUNTRIES[p.origin]?.en ?? '' : '') } : next
  }) })
  const bad = (field: string, line?: number) => (tried ? problems.find((x) => x.field === field && x.line === line)?.text : undefined)
  const submit = () => { if (!types.length || problems.length) return setTried(true); onCreate(facts, types) }
  const LABEL: Record<keyof FactLine, string> = { article: 'Artikelnummer', description: 'Varubeskrivning', hsCode: 'Varukod', origin: 'Ursprungsland', quantity: 'Antal', unitPrice: `Pris per enhet${facts.fields.currency ? `, ${facts.fields.currency}` : ''}`, netWeight: 'Nettovikt, kg' }
  return (
    <Modal open wide="xl" onClose={onClose} title={again ? 'Ändra uppgifterna' : 'Skapa dokumenten ur samma uppgifter'} sub={again ? 'En ändring ger en ny version av alla skapade dokument.' : 'Du anger varje uppgift en gång. Alla dokument får exakt samma värde.'} footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" icon={FilePen} onClick={submit}>{again ? 'Skapa ny version' : 'Skapa'} av {types.length} dokument</Button></>}>
      <div className="space-y-5" data-testid="skapa-dokument">
        <fieldset><legend className="mb-2 font-medium">Dokument som ska skapas</legend>
          <ul className="grid gap-2 sm:grid-cols-3">{offered.map((t) => <li key={t} className="rounded-lg border border-line px-3 py-2"><Checkbox checked={types.includes(t)} onChange={(v) => setTypes(v ? offered.filter((x) => x === t || types.includes(x)) : types.filter((x) => x !== t))} label={DRAFT_ONLY[t]?.sv ?? DOC[t].sv} disabled={had.includes(t)} />{(DRAFT_ONLY[t] || had.includes(t)) && <p className="mt-0.5 pl-6 text-xs text-ink-3">{had.includes(t) ? 'Redan skapat. Uppdateras alltid tillsammans med de andra.' : 'Endast underlag. Utfärdas av någon annan.'}</p>}</li>)}</ul>
          {tried && !types.length && <p className="mt-2 text-[13px] text-err" role="alert">Välj minst ett dokument.</p>}
        </fieldset>
        {ship && !again && <Notice>Uppgifterna är hämtade från försändelsen {ship.id} och produktregistret. Kontrollera dem innan du skapar dokumenten.</Notice>}
        <fieldset data-testid="skapa-rader"><legend className="mb-1 font-medium">Varor, en rad per produkt</legend><p className="mb-2 text-[13px] text-ink-3">Antal, vikt och belopp summeras av ClearPort. Samma rader används i alla dokument.</p>
          <ul className="space-y-3">{facts.lines.map((l, i) => <li key={i} className="rounded-lg border border-line p-3" data-rad={i}>
            <div className="mb-2 flex items-center justify-between gap-3"><p className="text-[13px] font-medium text-ink-2">Rad {i + 1}{l.article.trim() ? `, ${l.article.trim()}` : ''}</p>{facts.lines.length > 1 && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setFacts({ ...facts, lines: facts.lines.filter((_, n) => n !== i) })}>Ta bort raden</Button>}</div>
            <div className="grid gap-x-3 gap-y-3 sm:grid-cols-6">{cols.map((k) => <Field key={k} label={LABEL[k]} className={k === 'description' ? 'sm:col-span-4' : 'sm:col-span-2'} error={bad(k, i)}>{(fid) => <Input id={fid} data-fact={`${k}-${i}`} value={l[k]} inputMode={k === 'quantity' ? 'numeric' : k === 'unitPrice' || k === 'netWeight' ? 'decimal' : undefined} aria-invalid={bad(k, i) ? true : undefined} onChange={(e) => setLine(i, k, e.target.value)} />}</Field>)}</div>
          </li>)}</ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><Button size="sm" icon={FilePlus2} onClick={() => setFacts({ ...facts, lines: [...facts.lines, emptyLine()] })}>Lägg till rad</Button>
            <dl className="tnum flex flex-wrap gap-x-6 gap-y-1 text-[13px]" data-testid="skapa-summor" aria-live="polite"><div className="flex gap-1.5"><dt className="text-ink-3">Antal totalt</dt><dd className="font-medium">{sums.quantity.replace(' pcs', ' st')}</dd></div><div className="flex gap-1.5"><dt className="text-ink-3">Nettovikt</dt><dd className="font-medium">{sums.netWeight}</dd></div>{cols.includes('unitPrice') && <div className="flex gap-1.5"><dt className="text-ink-3">Totalbelopp</dt><dd className="font-medium">{sums.total}</dd></div>}</dl></div>
          {bad('lines') && <p className="mt-2 text-[13px] text-err" role="alert">{bad('lines')}</p>}
        </fieldset>
        {FACT_GROUPS.map((g) => { const fields = g.fields.filter((k) => need.has(k)); return fields.length > 0 && (
          <fieldset key={g.title}><legend className="mb-2 font-medium">{g.title}</legend>
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">{fields.map((k) => { const used = types.filter((t) => DOC_FIELDS[t].includes(k))
              return <Field key={k} label={FIELD[k].sv} className={cls((k === 'seller' || k === 'buyer') && 'sm:col-span-2')} hint={used.length === types.length ? 'Används i alla valda dokument' : `Används i ${used.map((t) => DOC[t].short.toLowerCase()).join(', ')}`} error={bad(k)}>{(fid) => <Input id={fid} data-fact={k} value={facts.fields[k] ?? ''} aria-invalid={bad(k) ? true : undefined} onChange={(e) => setFacts({ ...facts, fields: { ...facts.fields, [k]: e.target.value } })} />}</Field> })}</div>
          </fieldset>) })}
        {tried && problems.length > 0 && <Notice tone="warn" title={`${problems.length} ${problems.length === 1 ? 'uppgift behöver rättas' : 'uppgifter behöver rättas'}`}><ul className="list-disc pl-4" role="alert">{problems.slice(0, 8).map((x) => <li key={x.text}>{x.text}</li>)}{problems.length > 8 && <li>och {problems.length - 8} till.</li>}</ul></Notice>}
        {replaces.length > 0 && <Notice tone="warn">Det finns redan {replaces.map((t) => DOC[t].def).join(', ')} från någon annan. De nya versionerna ersätter dem i granskningen. Originalen ligger kvar i listan.</Notice>}
        <Notice>Dokumenten skapas som utkast och kontrolleras direkt, rad för rad, mot försändelsen och produktregistret. Du ansvarar för att uppgifterna stämmer med varorna. Konossement, fraktsedel och ursprungsintyg utfärdas av andra. Dem begär du från dokumentlistan, med ett färdigt meddelande.</Notice>
      </div>
    </Modal>
  )
}
/** Genomgående rättning: välj ett av de värden som dokumenten anger, eller skriv ett nytt, och inför det överallt. */
function UnifyModal({ f, plan, onClose, onDraft, onApply }: { f: Finding; plan: UnifyPlan; onClose: () => void; onDraft: (v: ReturnType<typeof unifyValues>) => void; onApply: (v: ReturnType<typeof unifyValues>) => void }) {
  const [pick, setPick] = useState<string | null>(plan.suggested), [own, setOwn] = useState('')
  const value = (pick ?? own).trim(), values = value ? unifyValues(plan, value) : [], changed = [...new Set(values.map((v) => DOC[v.type].sv))], kept = [...new Set(plan.refs.filter((r) => r.value === value).map((r) => DOC[r.type].sv))]
  const label = FIELD[plan.field].sv
  return (
    <Modal open onClose={onClose} title="Gör uppgiften lika i alla dokument" sub={`${label}. ${f.title}.`} footer={<><Button onClick={onClose}>Avbryt</Button><Button disabled={!values.length} onClick={() => onDraft(values)}>Spara som utkast</Button><Button variant="primary" icon={Equal} disabled={!values.length} onClick={() => onApply(values)}>Inför i {changed.length || 'alla'} dokument</Button></>}>
      <div className="space-y-4" data-testid="genomgaende">
        <div role="radiogroup" aria-label={`Värde för ${label.toLowerCase()}`} className="space-y-2">
          {plan.options.map((o) => { const on = pick === o.value; return (
            <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setPick(o.value)} className={cls('flex w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors', on ? 'border-cobalt-600 bg-cobalt-50' : 'border-line hover:bg-canvas')}>
              <span aria-hidden className={cls('mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-cobalt-600' : 'border-ink-3')}>{on && <span className="size-2 rounded-full bg-cobalt-600" />}</span>
              <span className="min-w-0 flex-1"><span className="tnum block text-[15px] font-semibold break-words">{o.value}</span><span className="mt-0.5 block text-[13px] text-ink-3">{o.proposed ? 'Föreslaget värde, står inte i något dokument' : `Står i ${o.docs.map((t) => DOC[t].sv.toLowerCase()).join(', ')}`}</span></span>
              {o.registry && <Badge tone="ok" icon={Database}>Stämmer med produktregistret</Badge>}
            </button>) })}
          <div className={cls('rounded-lg border px-3.5 py-3 transition-colors', pick === null ? 'border-cobalt-600 bg-cobalt-50' : 'border-line')}>
            <Field label="Eller skriv det värde som ska gälla">{(id) => <Input id={id} value={own} placeholder={plan.options[0].value} onFocus={() => setPick(null)} onChange={(e) => { setOwn(e.target.value); setPick(null) }} />}</Field>
          </div>
        </div>
        {f.registry && !plan.options.some((o) => o.registry) && <p className="text-[13px] text-ink-2">Produktregistret anger {f.registry}.</p>}
        <p className="text-[13px] text-ink-2" aria-live="polite">{!value ? 'Välj ett värde eller skriv ett nytt.' : !values.length ? 'Alla dokument anger redan det värdet.' : `Ny version skapas av ${changed.join(', ').toLowerCase()}.${kept.length ? ` ${kept.join(', ')} anger redan värdet och lämnas orört.` : ''}`}</p>
        <Notice>Originalen ändras inte. Kontrollera värdet med den som har utfärdat dokumenten. Du ansvarar för att rättelsen stämmer med verkligheten.</Notice>
      </div>
    </Modal>
  )
}
function DraftModal({ f, docs, onClose, onSave }: { f: Finding; docs: DocRecord[]; onClose: () => void; onSave: (v: { type: DocType; field: FieldKey; value: string }[]) => void }) {
  const [v, setV] = useState(f.fix.map((x) => ({ ...x })))
  return (
    <Modal open onClose={onClose} title="Rätta i ett separat utkast" sub="Originalet ändras inte. Utkastet räknas först när det är godkänt." footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" disabled={v.some((x) => !x.value.trim())} onClick={() => onSave(v)}>Spara utkast</Button></>}>
      <div className="space-y-4">{v.map((x, i) => { const d = docs.find((q) => q.type === x.type); return <Field key={i} label={`${DOC[x.type].sv}: ${FIELD[x.field].sv.toLowerCase()}`} hint={`I dag: ${d?.fields[x.field] || 'saknas'}${d ? `. ${locationOf(d, x.field)}` : ''}`}>{(id) => <Input id={id} value={x.value} onChange={(e) => setV(v.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)))} />}</Field> })}<Notice>Kontrollera uppgiften med den som har utfärdat dokumentet. Du ansvarar för att rättelsen stämmer med verkligheten.</Notice></div>
    </Modal>
  )
}
function EditFields({ d, onClose }: { d: DocRecord; onClose: () => void }) {
  const s = useStore()
  const [type, setType] = useState(d.type), [f, setF] = useState(d.fields), [rows, setRows] = useState<DocLine[]>(d.lines ?? [])
  const cols = rowColumns(type, d.reading?.issues ?? [], d.lines ?? []), withRows = !!cols && rows.length > 0
  // Med varurader räknas dessa uppgifter ur raderna och behöver inte skrivas två gånger
  const derived = new Set<FieldKey>(withRows ? (['article', 'description', 'hsCode', 'origin', 'unitPrice'] as const).filter((k) => cols.includes(k)) : [])
  const unsure = unsureCharge(d.reading?.issues ?? []), hasCharge = withRows && cols.includes('amount')
  const [charge, setCharge] = useState(unsure || !d.reading?.extra ? '' : plain(d.reading.extra))
  const setCell = (i: number, k: keyof DocLine, v: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
  const save = () => {
    if (!s.guard('dokument')) return
    const lines = withRows ? rows.filter((r) => cols.some((k) => r[k].trim())).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.trim()])) as unknown as DocLine) : []
    // Ett tal som skrivs in här har ett ensamt komma eller en ensam punkt som decimaltecken
    lines.forEach((l) => { for (const k of ['quantity', 'unitPrice', 'netWeight', 'amount'] as const) { const n = formNumber(l[k]); if (n !== null && n !== parseNumber(l[k]) && !d.lines?.some((o) => o[k] === l[k])) l[k] = `${plain(n)} ${l[k].match(/[a-zåäö]+$/i)?.[0] ?? ''}`.trim() } })
    // Ett tomt fält betyder att en osäker avgift inte har bekräftats. Annars gäller det som står där.
    const typed = formNumber(charge), confirmed = !unsure || typed !== null, extra = typed ?? (unsure ? d.reading?.extra : 0)
    const open = openIssues(d.reading?.issues ?? [], lines, confirmed)
    const sums = lines.length ? totalsOf(lines, f.currency ?? '') : null, all = { ...f }
    if (sums) for (const k of derived) all[k] = sums[k as 'article'] || f[k]
    const re = refreshTotals(all, d, lines, extra)
    const keep = Object.fromEntries(DOC_FIELDS[type].filter((k) => re.fields[k]?.trim()).map((k) => [k, re.fields[k]!.trim()]))
    s.updateDocFields(d.shipmentId, d.id, keep, type, lines, open, re.derived, hasCharge ? extra : undefined); s.setReview({ phase: 'idle', selected: null, checks: [] })
    s.log({ area: 'Dokument', action: 'Utlästa uppgifter kontrollerade', object: d.fileName ?? DOC[type].sv, link: `/dokument?forsandelse=${d.shipmentId}`, after: `${Object.keys(keep).length} uppgifter${lines.length ? `, ${lines.length} varurader` : ''}`, decision: 'Kontrollerad av människa' }); s.toast('Uppgifterna är sparade.'); onClose()
  }
  return (
    <Modal open wide onClose={onClose} title="Kontrollera utlästa uppgifter" sub={d.fileName} footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" onClick={save}>Spara uppgifter</Button></>}>
      <Notice className="mb-4">{Object.keys(d.fields).length ? 'Textutläsningen kan ta fel. Jämför med dokumentet och rätta vid behov.' : 'Dokumentet saknar läsbar text, till exempel för att det är en bild eller inskannat. Demon har ingen texttolkning av bilder, så uppgifterna behöver fyllas i för hand.'}</Notice>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Dokumenttyp" className="sm:col-span-2">{(id) => <Select id={id} value={type} onChange={(e) => setType(e.target.value as DocType)}>{DOC_TYPES.map((t) => <option key={t} value={t}>{DOC[t].sv}</option>)}</Select>}</Field>{DOC_FIELDS[type].filter((k) => !derived.has(k)).map((k) => <Field key={k} label={FIELD[k].sv}>{(id) => <Input id={id} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>)}</div>
      {cols && <section className="mt-6" data-testid="radredigering"><h3 className="font-semibold">Varurader</h3><p className="text-[13px] text-ink-3">En rad per produkt, som i dokumentet. Skriv tal utan tusentalsavgränsare, till exempel 1250 eller 1,25.</p>
        {d.reading && d.reading.issues.length > 0 && <Notice tone="warn" className="mt-3" title="Kontrollera särskilt"><ul className="list-disc space-y-0.5 pl-4">{d.reading.issues.map((x) => <li key={x}>{x}</li>)}</ul></Notice>}
        {rows.length > 0 && <div className="mt-3 overflow-x-auto"><table className="w-full border-collapse text-left"><thead><tr className="text-xs text-ink-3">{cols.map((k) => <th key={k} className="pr-2 pb-1 font-medium">{k === 'amount' ? 'Belopp' : k === 'quantity' ? 'Antal' : FIELD[k].sv}</th>)}<th><span className="sr-only">Ta bort</span></th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{cols.map((k) => <td key={k} className={cls('pr-2 pb-2', k === 'description' ? 'min-w-52' : 'min-w-28')}><Input aria-label={`${k === 'amount' ? 'Belopp' : FIELD[k].sv}, rad ${i + 1}`} value={r[k]} onChange={(e) => setCell(i, k, e.target.value)} /></td>)}<td className="pb-2"><IconButton label={`Ta bort rad ${i + 1}`} icon={Trash2} onClick={() => setRows(rows.filter((_, n) => n !== i))} /></td></tr>)}</tbody></table></div>}
        <Button size="sm" className="mt-2" icon={Plus} onClick={() => setRows([...rows, { ...emptyLine(), amount: '' }])}>Lägg till varurad</Button>
        {hasCharge && <div className="mt-4 max-w-sm"><Field label="Frakt, moms och rabatt, sammanlagt" hint={unsure ? `Läst som ${plain(d.reading?.extra ?? 0)}, men talet kan läsas på två sätt. Skriv beloppet för att bekräfta det.` : 'Ingår i totalbeloppet men är inte varor. Skriv rabatt med minustecken.'}>{(id) => <Input id={id} value={charge} onChange={(e) => setCharge(e.target.value)} />}</Field></div>}</section>}
    </Modal>
  )
}

function Viewer({ d, active, findings, selected, onEdit }: { d: DocRecord; active: boolean; findings: Finding[]; selected: Finding | null; onEdit: () => void }) {
  const flags = new Map<FieldKey, 'err' | 'warn'>()
  for (const f of findings) for (const x of f.refs) if (x.docId === d.id && x.deviates) flags.set(x.field, f.severity === 'Kritiskt fel' ? 'err' : flags.get(x.field) ?? 'warn')
  const focus = selected?.refs.find((x) => x.docId === d.id)?.field ?? null
  return (
    <Card pad={false} title={DOC[d.type].sv} sub={`Version ${d.version}, ${d.state.toLowerCase()}${active ? '' : d.state === 'Utkast' ? ', räknas inte förrän det är godkänt' : ', ersatt av en senare version'} · ${d.createdBy}, ${dateTime(d.createdAt)}`} action={<div className="flex gap-1">{d.source === 'Uppladdad' && <Button size="sm" icon={PencilLine} onClick={onEdit}>Kontrollera uppgifter</Button>}<Menu width="w-56" trigger={({ toggle, open }) => <IconButton label="Ladda ner dokumentet" icon={Download} aria-expanded={open} onClick={toggle} />}>{(c) => <>{d.fileKey && <MenuItem icon={FileText} onClick={() => { c(); void idbGet<File>(`file:${d.fileKey}`).then((b) => b ? download(d.fileName ?? 'dokument', b) : st().toast('Filen finns inte kvar i webbläsaren.', 'fel')) }}>Originalfilen</MenuItem>}<MenuItem icon={Download} onClick={() => { c(); void documentPdf(d).then((b) => download(`${DOC[d.type].short.toLowerCase()}-${d.fields.docNo ?? 'dokument'}-v${d.version}.pdf`, b)) }}>{d.fileKey ? 'Uppgifterna som PDF' : 'Dokumentet som PDF'}</MenuItem></>}</Menu></div>}>
      <div className="max-h-[820px] overflow-auto border-t border-line bg-desk p-4 scroll-thin sm:p-6">{d.source === 'Uppladdad' && LINE_FIELDS[d.type] && (d.lines || d.reading) && <ReadRows d={d} onEdit={onEdit} />}{d.fileKey ? <FileView d={d} flags={flags} focus={focus} /> : <Paper d={d} flags={flags} focus={focus} />}</div>
    </Card>
  )
}
/** Varuraderna som lästes ur filen, med det som inte kunde läsas säkert. Visas ovanför filen så att de går att jämföra. */
function ReadRows({ d, onEdit }: { d: DocRecord; onEdit: () => void }) {
  const lines = d.lines ?? [], issues = d.reading?.issues ?? [], cols = rowColumns(d.type, issues, lines)!.filter((k) => lines.some((l) => l[k]))
  const right = (k: keyof DocLine) => k === 'quantity' || k === 'unitPrice' || k === 'netWeight' || k === 'amount'
  return (
    <section data-testid="utlasta-rader" className="mx-auto mb-4 max-w-[680px] rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5"><h3 className="font-semibold">Varurader i filen</h3><Badge tone={issues.length ? 'warn' : 'ok'}>{!lines.length ? 'Inga lästa' : `${lines.length} ${lines.length === 1 ? 'rad' : 'rader'}`}</Badge>{d.reading?.confirmed && <span className="text-[13px] text-ink-3">Kontrollerade för hand</span>}<Button size="sm" variant="ghost" className="ml-auto" icon={PencilLine} onClick={onEdit}>{lines.length ? 'Rätta raderna' : 'Fyll i raderna'}</Button></div>
      {issues.length > 0 && <div className="border-t border-line bg-warn-bg px-4 py-2.5 text-[13px]"><p className="font-medium text-warn">Kontrollera mot dokumentet</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{issues.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {lines.length > 0 && <div className="max-h-72 overflow-auto border-t border-line scroll-thin"><table className="w-full border-collapse text-left text-[12.5px]"><thead><tr className="border-b border-line text-xs text-ink-3"><th className="py-1.5 pr-3 pl-4 font-medium">#</th>{cols.map((k) => <th key={k} className={cls('py-1.5 pr-4 font-medium whitespace-nowrap', right(k) && 'text-right')}>{k === 'amount' ? 'Belopp' : k === 'quantity' ? 'Antal' : FIELD[k].sv}</th>)}</tr></thead><tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line-2 align-top last:border-0"><td className="py-1.5 pr-3 pl-4 text-ink-3">{i + 1}</td>{cols.map((k) => <td key={k} className={cls('py-1.5 pr-4', k === 'description' ? 'min-w-40' : 'whitespace-nowrap', right(k) && 'tnum text-right')}>{l[k] || <span className="text-ink-3">Saknas</span>}</td>)}</tr>)}</tbody></table></div>}
      {!!d.reading?.extra && <p className="border-t border-line px-4 py-2 text-[13px] text-ink-2">Poster som inte är varor, till exempel frakt, rabatt eller moms: <span className="tnum">{d.reading.extra.toLocaleString('sv-SE')} {d.fields.currency}</span></p>}
    </section>
  )
}
const mark = (t?: 'err' | 'warn') => (t === 'err' ? 'bg-err-bg shadow-[0_0_0_4px_var(--color-err-bg)] text-err font-semibold' : t === 'warn' ? 'bg-warn-bg shadow-[0_0_0_4px_var(--color-warn-bg)] text-warn font-semibold' : '')
/** Exempeldokument ritade som ett utskrivet original. Fälten kommer ur samma data som jämförelsemotorn läser. */
function Paper({ d, flags, focus }: { d: DocRecord; flags: Map<FieldKey, 'err' | 'warn'>; focus: FieldKey | null }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (focus) reveal(box.current?.querySelector(`[data-field="${focus}"]`), 'center') }, [focus])
  const have = new Set(DOC_FIELDS[d.type].filter((k) => k in d.fields))
  const V = ({ k, big }: { k: FieldKey; big?: boolean }) => <span data-field={k} title={flags.has(k) ? 'Avviker' : undefined} className={cls('inline-block rounded-sm', big && 'font-semibold', mark(flags.get(k)), focus === k && 'outline-2 outline-offset-4 outline-cobalt-600')}>{d.fields[k] || '(blank)'}</span>
  const block = (k: FieldKey, label?: string) => have.has(k) && <div key={k} className="min-w-0"><p className="text-[10.5px] tracking-wide text-[#6b7280]">{label ?? FIELD[k].en}</p><div className="mt-0.5"><V k={k} /></div></div>
  const line = (['article', 'description', 'hsCode', 'origin', 'quantity', 'unitPrice'] as FieldKey[]).filter((k) => have.has(k))
  const sums = (['packages', 'netWeight', 'grossWeight', 'total', 'currency'] as FieldKey[]).filter((k) => have.has(k))
  // Flera produkter visas på var sin rad. Dokumentets sammanlagda uppgifter står under raderna.
  const rows = shownLines(d), rowCols = rows ? LINE_FIELDS[d.type]! : []
  const totals = rows ? (['quantity', ...sums] as FieldKey[]).filter((k) => have.has(k)) : sums
  const dev = rows ? (['article', 'description', 'hsCode', 'origin'] as FieldKey[]).filter((k) => have.has(k) && (flags.has(k) || focus === k)) : []
  return (
    <div ref={box} lang="en" data-theme="ljus" className="mx-auto min-h-[560px] max-w-[680px] bg-surface text-ink px-6 py-7 text-[12.5px] leading-[18px] shadow-pop sm:px-9">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy-900 pb-3"><div><p className="text-[17px] leading-6 font-bold tracking-[0.02em]">{docTitle(d).en}</p><p className="text-[10.5px] text-[#6b7280]">Fictitious document for demonstration</p></div><div className="text-right">{have.has('docNo') && <p><span className="text-[#6b7280]">No </span><V k="docNo" big /></p>}{have.has('date') && <p><span className="text-[#6b7280]">Date </span><V k="date" /></p>}</div></div>
      <div className="grid gap-x-8 gap-y-4 border-b border-line py-4 sm:grid-cols-2">{block('seller', d.type === 'bl' ? 'Shipper' : d.type === 'spec' ? 'Manufacturer' : undefined)}{block('buyer', d.type === 'bl' ? 'Consignee' : undefined)}{block('incoterm')}{block('portLoad')}{block('portDischarge')}{block('container')}</div>
      {rows && <div className="py-4"><div className="overflow-x-auto"><table className="w-full border-collapse text-left" data-testid="varurader"><thead><tr className="border-b border-ink-3/40 align-bottom text-[10.5px] text-[#6b7280]"><th className="py-1.5 pr-3 font-medium">#</th>{rowCols.map((k) => <th key={k} className={cls('py-1.5 pr-3 font-medium', (k === 'quantity' || k === 'unitPrice' || k === 'netWeight' || k === 'amount') && 'text-right')}>{LINE_LABEL[k]}</th>)}</tr></thead><tbody>{rows.map((l, i) => <tr key={i} className="border-b border-line align-top last:border-0"><td className="py-2 pr-3 text-[#6b7280]">{i + 1}</td>{rowCols.map((k) => <td key={k} className={cls('py-2 pr-3', k === 'description' ? 'min-w-40' : 'whitespace-nowrap', (k === 'quantity' || k === 'unitPrice' || k === 'netWeight' || k === 'amount') && 'tnum text-right')}>{l[k] || '(blank)'}</td>)}</tr>)}</tbody></table></div>{dev.length > 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2">{dev.map((k) => block(k, `${FIELD[k].en}, as stated`))}</div>}</div>}
      {!rows && line.length > 0 && <div className="py-4">{d.type === 'spec' ? <div className="grid gap-4">{line.map((k) => block(k))}{block('material')}{block('features')}</div> : <div className="overflow-x-auto"><table className="w-full border-collapse text-left"><thead><tr className="border-b border-ink-3/40 align-bottom text-[10.5px] text-[#6b7280]">{line.map((k) => <th key={k} className="py-1.5 pr-3 font-medium">{FIELD[k].en}</th>)}</tr></thead><tbody><tr className="align-top">{line.map((k) => <td key={k} className={cls('py-2.5 pr-3', k === 'description' ? 'min-w-40' : k === 'article' && !/[,;]/.test(d.fields.article ?? '') ? 'min-w-16 whitespace-nowrap' : 'min-w-16')}><V k={k} /></td>)}</tr></tbody></table></div>}</div>}
      {totals.length > 0 && <dl className="ml-auto w-full max-w-72 border-t border-ink-3/40 pt-2">{totals.map((k) => <div key={k} className="flex justify-between gap-6 py-1.5"><dt className="text-[#6b7280]">{rows && (k === 'quantity' || k === 'netWeight') ? `Total ${FIELD[k].en.toLowerCase()}` : FIELD[k].en}</dt><dd className="tnum text-right"><V k={k} big={k === 'total'} /></dd></div>)}</dl>}
      {d.note && <p className="mt-6 border-t border-line pt-3 text-[11px] text-[#6b7280]" lang={d.source === 'Skapad' ? 'en' : 'sv'}>{d.note}</p>}
    </div>
  )
}
/** Visar en uppladdad fil. PDF ritas med PDF.js och de fält som hittats markeras på sidan. */
function FileView({ d, flags, focus }: { d: DocRecord; flags: Map<FieldKey, 'err' | 'warn'>; focus: FieldKey | null }) {
  const [state, setState] = useState<{ kind: 'load' | 'gone' | 'img' | 'pdf' | 'text'; url?: string; text?: string; pages?: string[]; n?: number }>({ kind: 'load' })
  useEffect(() => {
    let live = true, url = ''
    void (async () => {
      try {
        const f = await idbGet<File>(`file:${d.fileKey}`)
        if (!f) return live && setState({ kind: 'gone' })
        if (f.type.startsWith('image/')) { url = URL.createObjectURL(f); return live && setState({ kind: 'img', url }) }
        if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(d.fileName ?? '')) { const text = await f.text(); return live && setState({ kind: 'text', text }) }
        const { getDocument } = await pdfjs(), pdf = await getDocument({ data: await f.arrayBuffer(), verbosity: 0 }).promise, pages: string[] = []
        for (let n = 1; n <= Math.min(pdf.numPages, 10) && live; n++) {
          const p = await pdf.getPage(n), v = p.getViewport({ scale: 1.6 }), c = document.createElement('canvas')
          c.width = v.width; c.height = v.height
          await p.render({ canvas: c, viewport: v }).promise
          pages.push(c.toDataURL('image/jpeg', 0.88))
          if (live) setState({ kind: 'pdf', pages: [...pages], n: pdf.numPages })
        }
        await pdf.loadingTask.destroy()
      } catch { if (live) setState({ kind: 'gone' }) }
    })()
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [d.fileKey, d.fileName])
  if (state.kind === 'load') return <p className="flex items-center justify-center gap-2 py-20 text-ink-2"><LoaderCircle size={17} className="animate-spin" aria-hidden />Öppnar dokumentet</p>
  if (state.kind === 'gone') return <div className="space-y-3"><Notice tone="warn">Filen kan inte visas. De utlästa uppgifterna finns kvar.</Notice><Paper d={d} flags={flags} focus={focus} /></div>
  if (state.kind === 'img') return <img src={state.url} alt={d.fileName} className="mx-auto max-w-full shadow-pop" />
  if (state.kind === 'text') return <pre data-theme="ljus" className="mx-auto max-w-[680px] bg-surface text-ink p-6 text-[12.5px] leading-5 whitespace-pre-wrap shadow-pop">{state.text}</pre>
  return <div data-theme="ljus" className="mx-auto max-w-[680px] space-y-4">{state.pages!.map((src, i) => <div key={i} className="relative shadow-pop"><img src={src} alt={`Sida ${i + 1} av ${d.fileName}`} className="w-full" />{Object.entries(d.boxes ?? {}).filter(([, b]) => b.page === i + 1).map(([k, b]) => { const t = flags.get(k as FieldKey); return <span key={k} title={FIELD[k as FieldKey].sv} style={{ left: `${b.x * 100 - 0.4}%`, top: `${b.y * 100 - 0.2}%`, width: `${b.w * 100 + 0.8}%`, height: `${b.h * 100 + 0.4}%` }} className={cls('absolute rounded-sm mix-blend-multiply', t === 'err' ? 'bg-[#f9b4ae]' : t === 'warn' ? 'bg-[#fbd9a5]' : 'bg-cobalt-100/70', focus === k && 'outline-2 outline-cobalt-600')} /> })}</div>)}{(state.n ?? 0) > 10 && <p className="text-center text-[13px] text-ink-2">De första tio av {state.n} sidor visas.</p>}</div>
}
