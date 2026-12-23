import { Camera, Check, ChevronDown, CircleCheck, CircleHelp, Database, ExternalLink, FileDown, FileSpreadsheet, FileText, ImageUp, Link2, LoaderCircle, PencilLine, RefreshCw, Save, ScanSearch, Send, Text, UploadCloud, UserRoundCheck, type LucideIcon } from 'lucide-react'
import { reveal } from '@/lib/scroll'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { COUNTRIES, country, tariff, TARIFF } from '@/data/nomenclature'
import { CATEGORIES, FAMILIES } from '@/data/products'
import type { Product } from '@/data/types'
import { detectAnswers, identify, missingQuestions, PROFILES, type Profile } from '@/engine/classify'
import { explain, levelCode, type Origin } from '@/engine/explain'
import { profileFor } from '@/engine/profiles'
import { readPdf } from '@/lib/extract'
import { download, readTable } from '@/lib/files'
import { cls, code, date, duty, num } from '@/lib/format'
import { TARIFF_DATA } from '@/data/tulldata'
import { rateText } from '@/lib/rate'
import { RateBadge, RateSource } from '@/ui/rate'
import { classificationPdf } from '@/lib/pdf'
import { classifier } from '@/services/demo'
import { CLASSIFY_STEPS, ERP_SYNC_STEPS, type Method, useStore } from '@/store/store'
import { Badge, Button, Card, ConfirmModal, Dl, Field, Input, Modal, Notice, Page, ProductBadge, Progress, SearchInput, Select, Segmented, Table, Td, Textarea, Th } from '@/ui'
import { Dropzone } from '@/ui/Dropzone'
import { Code, imageUrl, Thumb } from '@/ui/product'
import { rowsToProducts } from './Products'
import { TaskModal } from './Tasks'

const METHODS: { id: Method; label: string; icon: LucideIcon }[] = [
  { id: 'camera', label: 'Fotografera produkt', icon: Camera }, { id: 'image', label: 'Ladda upp produktbild', icon: ImageUp }, { id: 'text', label: 'Beskriv med text', icon: Text }, { id: 'pdf', label: 'Produktblad i PDF', icon: FileText },
  { id: 'link', label: 'Produktlänk', icon: Link2 }, { id: 'file', label: 'Excel eller CSV', icon: FileSpreadsheet }, { id: 'erp', label: 'Hämta från ERP', icon: Database },
]
const st = () => useStore.getState()
const pickDemo = (p: Profile) => st().chooseProfile(p.id, { method: 'image', image: p.image, imageFacts: undefined, sourceName: `${p.image}.jpg`, sourceText: '', name: p.name, productId: undefined, ctx: { ...st().classify.ctx, origin: p.origin, from: p.origin, category: p.category, material: p.material, usage: p.usage } })

export function Classify() {
  const c = useStore((s) => s.classify)
  const stage = { input: 0, confirm: 0, questions: 1, analysing: 2, result: 3 }[c.phase]
  return (
    <Page title="AI-klassificering" sub="Underlag och följdfrågor ger ett motiverat förslag till varukod. Beslutet fattas av en människa." actions={c.phase === 'input' ? <Button variant="primary" icon={ScanSearch} onClick={() => pickDemo(PROFILES[0])}>Testa med exempelprodukt</Button> : <Button icon={RefreshCw} onClick={() => st().resetClassify()}>Ny klassificering</Button>}>
      <ol className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-[13px]" aria-label="Steg">
        {['Underlag', 'Följdfrågor', 'Analys', 'Förslag och beslut'].map((x, i) => <li key={x} aria-current={i === stage ? 'step' : undefined} className={cls('flex items-center gap-2', i === stage ? 'font-medium text-ink' : 'text-ink-3')}><span className={cls('tnum flex size-5 items-center justify-center rounded-full text-xs font-semibold', i < stage ? 'bg-ok text-on-status' : i === stage ? 'bg-cobalt-600 text-on-accent' : 'bg-line text-ink-2')}>{i < stage ? <Check size={12} aria-hidden /> : i + 1}</span>{x}</li>)}
      </ol>
      {c.phase === 'input' && <InputPhase />}
      {c.phase === 'confirm' && <ConfirmPhase />}
      {c.phase === 'questions' && <QuestionPhase />}
      {c.phase === 'analysing' && <Analysing />}
      {c.phase === 'result' && c.result && <Result />}
    </Page>
  )
}

/** Går vidare när produkttypen kan avgöras ur text. Annars får användaren bekräfta den. */
function proceed(text: string, x: { method: Method; sourceName?: string }) {
  const hit = identify(text), s = st()
  s.setClassify({ sourceText: text, sourceName: x.sourceName, method: x.method, image: undefined, productId: undefined })
  if (!hit) return s.setClassify({ phase: 'confirm', profileId: null, name: text.split('\n').map((l) => l.trim()).find((l) => l.length > 3)?.slice(0, 60) ?? '' })
  s.chooseProfile(hit.profile.id, { sourceText: text, name: x.method === 'text' && text.length < 60 ? text : hit.profile.name })
}
async function takeImage(file: File) {
  const s = st()
  if (!file.type.startsWith('image/')) return s.toast('Filen är inte en bild. Välj JPG, PNG eller WebP.', 'fel')
  try {
    const f = await classifier.analyseImage(file)
    s.setClassify({ phase: 'confirm', profileId: null, image: URL.createObjectURL(file), sourceName: file.name, sourceText: '', name: '', productId: undefined, imageFacts: `${num(f.width)} × ${num(f.height)} bildpunkter. Dominerande färg i mitten: ${f.colour}.` })
  } catch { s.toast('Bilden kunde inte läsas. Prova en annan fil.', 'fel') }
}

/** De tre vanligaste sätten visas direkt. Övriga finns kvar under Fler sätt. */
const COMMON: Method[] = ['text', 'image', 'erp']
function InputPhase() {
  const c = useStore((s) => s.classify), setClassify = useStore((s) => s.setClassify)
  const [all, setAll] = useState(!COMMON.includes(c.method))
  const shown = METHODS.filter((m) => all || COMMON.includes(m.id)).sort((x, y) => Number(COMMON.includes(y.id)) - Number(COMMON.includes(x.id)) || COMMON.indexOf(x.id) - COMMON.indexOf(y.id))
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Card title="Vad ska klassificeras?" sub="Välj hur du vill lägga in varan." pad={false}>
        <div className="flex flex-wrap items-center gap-2 px-5 pt-2 pb-4" role="group" aria-label="Välj underlag">
          {shown.map((m) => <button key={m.id} type="button" aria-pressed={c.method === m.id} onClick={() => setClassify({ method: m.id })} className={cls('inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13.5px] font-medium transition-colors', c.method === m.id ? 'border-cobalt-600 bg-cobalt-50 text-cobalt-700' : 'border-line text-ink-2 hover:bg-canvas hover:text-ink')}><m.icon size={16} strokeWidth={1.8} aria-hidden />{m.label}</button>)}
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[13.5px] text-ink-2 hover:bg-line-2 hover:text-ink">{all ? 'Färre sätt' : 'Fler sätt'}<ChevronDown size={15} className={cls('transition-transform', all && 'rotate-180')} aria-hidden /></button>
        </div>
        <div className="border-t border-line p-5"><MethodInput method={c.method} /></div>
        <details className="group border-t border-line">
          <summary className="flex list-none items-center gap-2 px-5 py-3 font-medium hover:bg-canvas [&::-webkit-details-marker]:hidden"><ChevronDown size={16} className="text-ink-3 transition-transform group-open:rotate-180" aria-hidden />Uppgifter om varan<span className="font-normal text-ink-3">Valfritt. Ursprung, material och användning ger ett säkrare förslag.</span></summary>
          <div className="px-5 pt-1 pb-5"><ContextForm /></div>
        </details>
      </Card>
      <Card title="Prova med en exempelprodukt" sub="Tio produkter med färdiga bilder. Svaren på följdfrågorna påverkar resultatet.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{PROFILES.map((p) => <li key={p.id}><button type="button" onClick={() => pickDemo(p)} className="group block w-full overflow-hidden rounded-lg border border-line text-left transition-colors hover:border-cobalt-600"><img src={imageUrl(p.image, true)} alt="" width={160} height={120} className="aspect-[4/3] w-full bg-canvas object-cover" /><span className="block border-t border-line px-2.5 py-2 text-[13px] leading-4 font-medium group-hover:text-cobalt-700">{p.name}</span></button></li>)}</ul>
      </Card>
    </div>
  )
}
function ContextForm() {
  const c = useStore((s) => s.classify), set = (p: Partial<typeof c.ctx>) => st().setClassify({ ctx: { ...st().classify.ctx, ...p } })
  const opts = Object.entries(COUNTRIES).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)
  return (
    <div className="space-y-4">
      <Segmented label="Import eller export" value={c.ctx.direction} onChange={(d) => { if (d !== c.ctx.direction) set({ direction: d, from: c.ctx.to, to: c.ctx.from }) }} options={[{ id: 'Import', label: 'Import' }, { id: 'Export', label: 'Export' }]} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Ursprungsland" hint="Där varan är tillverkad">{(id) => <Select id={id} value={c.ctx.origin} onChange={(e) => set({ origin: e.target.value })}>{opts}</Select>}</Field><Field label="Avsändarland">{(id) => <Select id={id} value={c.ctx.from} onChange={(e) => set({ from: e.target.value })}>{opts}</Select>}</Field>
        <Field label="Destinationsland">{(id) => <Select id={id} value={c.ctx.to} onChange={(e) => set({ to: e.target.value })}>{opts}</Select>}</Field><Field label="Produktkategori">{(id) => <Select id={id} value={c.ctx.category} onChange={(e) => set({ category: e.target.value })}><option value="">Avgörs av underlaget</option>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
        <Field label="Material">{(id) => <Input id={id} value={c.ctx.material} placeholder="Till exempel stål och textil" onChange={(e) => set({ material: e.target.value })} />}</Field><Field label="Användningsområde">{(id) => <Input id={id} value={c.ctx.usage} placeholder="Till exempel kontor" onChange={(e) => set({ usage: e.target.value })} />}</Field>
      </div>
    </div>
  )
}
function MethodInput({ method }: { method: Method }) {
  if (method === 'camera') return <CameraInput />
  if (method === 'image') return <><Dropzone accept="image/*" onFiles={(f) => void takeImage(f[0])} title="Släpp en produktbild här eller välj från datorn" sub="JPG, PNG eller WebP" /><p className="mt-3 text-[13px] text-ink-3">Demon känner inte igen egna bilder. Du bekräftar själv vad bilden visar. Bilden stannar i webbläsaren.</p></>
  if (method === 'text') return <TextInput />
  if (method === 'pdf') return <PdfInput />
  if (method === 'link') return <LinkInput />
  if (method === 'file') return <TableInput />
  return <ErpInput />
}
function CameraInput() {
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<'off' | 'on' | 'error'>('off')
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }
  useEffect(() => stop, [])
  const start = async () => {
    try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); setState('on'); requestAnimationFrame(() => { if (video.current) { video.current.srcObject = stream.current; void video.current.play() } }) } catch { setState('error') }
  }
  const snap = () => {
    const v = video.current
    if (!v?.videoWidth) return
    const k = document.createElement('canvas'); k.width = v.videoWidth; k.height = v.videoHeight; k.getContext('2d')!.drawImage(v, 0, 0)
    k.toBlob((b) => { stop(); if (b) void takeImage(new File([b], 'foto.jpg', { type: 'image/jpeg' })) }, 'image/jpeg', 0.9)
  }
  return (
    <div>
      {state === 'on' ? <div className="space-y-3"><video ref={video} playsInline muted className="max-h-80 w-full rounded-lg bg-navy-950 object-contain" /><div className="flex gap-2"><Button variant="accent" icon={Camera} onClick={snap}>Ta bild</Button><Button onClick={() => { stop(); setState('off') }}>Stäng kameran</Button></div></div>
        : <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-ink-3/50 bg-canvas p-6 text-center"><p className="font-medium">Fotografera varan rakt framifrån mot en lugn bakgrund</p><Button variant="accent" icon={Camera} onClick={() => void start()}>Starta kameran</Button></div>}
      {state === 'error' && <Notice tone="warn" className="mt-3" title="Kameran kunde inte öppnas">Tillåt kameran i webbläsaren eller <label className="cursor-pointer font-medium text-cobalt-700 underline">välj en bild i stället<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files?.[0] && void takeImage(e.target.files[0])} /></label>.</Notice>}
    </div>
  )
}
function TextInput() {
  const [t, setT] = useState(''), [err, setErr] = useState('')
  const go = () => (t.trim().length < 4 ? setErr('Beskriv varan med minst några ord.') : proceed(t.trim(), { method: 'text' }))
  return <form onSubmit={(e) => { e.preventDefault(); go() }}><Field label="Beskriv varan" error={err} hint="Ange vad varan är, vad den består av och hur den används.">{(id) => <Textarea id={id} value={t} onChange={(e) => { setT(e.target.value); setErr('') }} className="min-h-32" placeholder="Kontorsstol i textil med gaspelare, svängbar, stomme av stål" />}</Field><div className="mt-3 flex flex-wrap gap-2"><Button type="submit" variant="accent">Fortsätt</Button><Button variant="ghost" onClick={() => setT('Vattenflaska i rostfritt stål med dubbla väggar och vakuumisolering, 0,5 liter')}>Fyll i ett exempel</Button></div></form>
}
function PdfInput() {
  const [busy, setBusy] = useState(false)
  const read = async (f: File) => {
    setBusy(true)
    try { const { text } = await readPdf(await f.arrayBuffer()); if (!text.trim()) st().toast('PDF-filen saknar läsbar text. Den kan vara inskannad. Bekräfta produkten själv.', 'info'); proceed(text, { method: 'pdf', sourceName: f.name }) } catch { st().toast('Filen kunde inte läsas som PDF.', 'fel') } finally { setBusy(false) }
  }
  return <Dropzone busy={busy} accept="application/pdf,.pdf" onFiles={(f) => void read(f[0])} title="Släpp ett produktblad här eller välj från datorn" sub="Texten läses i webbläsaren. Svar som framgår av produktbladet fylls i automatiskt." />
}
function LinkInput() {
  const [u, setU] = useState(''), [err, setErr] = useState('')
  const go = () => { try { const x = new URL(/^https?:/.test(u) ? u : `https://${u}`); if (!x.hostname.includes('.')) throw 0; proceed(decodeURIComponent(x.pathname + x.search).replace(/[-_/+.=?&]/g, ' '), { method: 'link', sourceName: x.hostname }) } catch { setErr('Ange en fullständig webbadress.') } }
  return <form onSubmit={(e) => { e.preventDefault(); go() }}><Field label="Länk till produktsidan" error={err} hint="Demon öppnar inte sidan. Den läser bara orden i adressen.">{(id) => <Input id={id} value={u} onChange={(e) => { setU(e.target.value); setErr('') }} placeholder="https://butik.example/tradlosa-horlurar-aura" />}</Field><div className="mt-3 flex flex-wrap gap-2"><Button type="submit" variant="accent">Fortsätt</Button><Button variant="ghost" onClick={() => setU('https://butik.example/arbetslampa-led-aluminium-230v')}>Fyll i ett exempel</Button></div></form>
}
function TableInput() {
  const s = useStore()
  const [res, setRes] = useState<{ ok: Product[]; bad: string[] } | null>(null), [err, setErr] = useState('')
  const read = async (f: File) => { setErr(''); try { setRes(rowsToProducts(await readTable(f), new Set(s.products.map((p) => p.sku.toLowerCase())))) } catch (e) { setRes(null); setErr(e instanceof Error ? e.message : 'Filen kunde inte läsas.') } }
  const add = (ps: Product[]) => { if (!s.guard('klassificera')) return false; s.addProducts(ps); s.log({ area: 'Produkt', action: 'Produkter importerade från fil', object: `${ps.length} produkter`, link: '/produkter?kalla=Filimport' }); return true }
  return (
    <div className="space-y-4">
      <Dropzone accept=".xlsx,.csv" onFiles={(f) => void read(f[0])} title="Släpp en produktlista här eller välj från datorn" sub="Excel (.xlsx) eller CSV med artikelnummer och namn. Mall finns i produktregistret." />
      {err && <Notice tone="err">{err}</Notice>}
      {res && <><p>{res.ok.length} produkter lästa{res.bad.length ? `, ${res.bad.length} rader hoppades över (${res.bad[0]})` : ''}.</p>
        {res.ok.length > 0 && <><div className="max-h-72 overflow-y-auto rounded-lg border border-line scroll-thin"><Table><thead><tr><Th>Artikel</Th><Th>Namn</Th><Th>Förslag</Th><Th>Status</Th><Th><span className="sr-only">Åtgärd</span></Th></tr></thead><tbody>{res.ok.slice(0, 100).map((p) => <tr key={p.id}><Td>{p.sku}</Td><Td>{p.name}</Td><Td><Code c={p.suggested} /></Td><Td><ProductBadge s={p.status} /></Td><Td><Button size="sm" onClick={() => { if (add([p])) s.classifyProduct(p) }}>Klassificera</Button></Td></tr>)}</tbody></Table></div>
          <Button variant="accent" onClick={() => { if (add(res.ok)) { s.toast(`${res.ok.length} produkter är tillagda och väntar på granskning.`); setRes(null) } }}>Lägg till alla i registret</Button></>}</>}
    </div>
  )
}
function ErpInput() {
  const s = useStore(), [q, setQ] = useState('')
  const imported = s.products.some((p) => p.source === 'Dynamics 365')
  const rows = useMemo(() => { const t = q.trim().toLowerCase(); return s.products.filter((p) => (imported ? p.source === 'Dynamics 365' : true) && (t ? p.sku.toLowerCase().includes(t) || p.name.toLowerCase().includes(t) : p.status !== 'Verifierad')).slice(0, 8) }, [q, s.products, imported])
  return (
    <div className="space-y-3">
      <p className="text-ink-2">{imported ? 'Produkter importerade från Dynamics 365 (simulerat).' : <>Inga produkter är importerade ännu. Här visas artiklar i registret som behöver granskas. <Link to="/integrationer?system=d365" className="font-medium text-cobalt-700 hover:underline">Anslut Dynamics 365</Link></>}</p>
      <SearchInput value={q} onChange={setQ} placeholder="Sök artikelnummer eller namn" />
      <ul className="divide-y divide-line-2 rounded-lg border border-line">{rows.map((p) => <li key={p.id} className="flex items-center gap-3 px-3 py-2"><Thumb p={p} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="text-[13px] text-ink-3">{p.sku} · {p.reason}</span></span><Button size="sm" onClick={() => s.classifyProduct(p)}>Klassificera</Button></li>)}{!rows.length && <li className="px-3 py-6 text-center text-ink-3">Inga artiklar matchar.</li>}</ul>
    </div>
  )
}

function Picture({ scanning }: { scanning?: boolean }) {
  const c = useStore((s) => s.classify), p = c.profileId ? profileFor(c.profileId) : null
  const product = useStore((s) => s.product(c.productId))
  const src = imageUrl(c.image ?? product?.image), known = !!p && !!c.image && c.image === p.image
  if (!src) return <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-canvas text-ink-3"><FileText size={24} strokeWidth={1.6} aria-hidden /><p className="max-w-[80%] truncate text-[13px]">{c.sourceName ?? 'Ingen bild i underlaget'}</p></div>
  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-canvas">
      <img src={src} alt={c.name || 'Uppladdad produktbild'} className={cls('w-full', known ? 'aspect-square object-cover' : 'max-h-96 object-contain')} />
      {known && !scanning && p.hotspots.map((h, i) => <span key={h.label} style={{ left: `${h.x}%`, top: `${h.y}%` }} className="tnum absolute flex size-6 -translate-1/2 items-center justify-center rounded-full border-2 border-white bg-cobalt-600 text-xs font-semibold text-on-accent shadow-pop" title={h.label}>{i + 1}</span>)}
      {scanning && <span className="absolute inset-x-0 h-0.5 animate-scanline bg-cobalt-500 shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-cobalt-600)_18%,transparent)]" aria-hidden />}
    </div>
  )
}
function Observations() {
  const c = useStore((s) => s.classify), p = c.profileId ? profileFor(c.profileId) : null
  if (!p) return null
  const known = c.image === p.image && p.hotspots.length > 0
  return (
    <div className="mt-4 space-y-4">
      {known && <div><h3 className="mb-1.5 text-[13px] font-medium">Identifierade egenskaper</h3><ol className="space-y-1 text-[13px] text-ink-2">{p.hotspots.map((h, i) => <li key={h.label} className="flex gap-2"><span className="tnum font-medium text-cobalt-700">{i + 1}</span>{h.label}</li>)}</ol></div>}
      {c.imageFacts && <p className="text-[13px] text-ink-3">{c.imageFacts}</p>}
      <Dl rows={[['Kategori', c.ctx.category], ['Material', c.ctx.material], ['Ursprung', country(c.ctx.origin)], ['Sträcka', `${country(c.ctx.from)} till ${country(c.ctx.to)}`]]} />
    </div>
  )
}
function ConfirmPhase() {
  const c = useStore((s) => s.classify)
  const [id, setId] = useState(''), [name, setName] = useState(c.name), [err, setErr] = useState(''), [task, setTask] = useState(false)
  const own = !!c.image
  const next = () => {
    if (!id) return setErr('Välj den produkttyp som stämmer bäst.')
    const p = profileFor(id)
    st().chooseProfile(id, { name: name.trim() || p.name, image: c.image, sourceText: `${c.sourceText} ${name}` })
  }
  const covered = new Set(PROFILES.map((p) => p.family))
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Card title="Underlag"><Picture />{c.imageFacts && <p className="mt-3 text-[13px] text-ink-3">{c.imageFacts}</p>}{c.sourceText && !own && <p className="mt-3 line-clamp-6 text-[13px] text-ink-2">{c.sourceText}</p>}</Card>
      <Card title={own ? 'Vad visar bilden?' : 'Vilken produkt gäller det?'} sub={own ? 'Demon gissar inte. En skarp version använder en bildmodell här, men du behöver fortfarande bekräfta.' : 'Underlaget räckte inte för att avgöra produkttypen.'}>
        <div className="max-w-xl space-y-4">
          <Field label="Produkttyp" error={err}>{(f) => <Select id={f} value={id} onChange={(e) => { setId(e.target.value); setErr('') }}><option value="">Välj produkttyp</option><optgroup label="Med fullständiga följdfrågor">{PROFILES.map((p) => <option key={p.id} value={p.id}>{p.description}</option>)}</optgroup><optgroup label="Övriga varugrupper">{FAMILIES.filter((f2) => !covered.has(f2.id)).map((f2) => <option key={f2.id} value={`fam:${f2.id}`}>{f2.name}</option>)}</optgroup></Select>}</Field>
          <Field label="Produktnamn" hint="Lämna tomt för att använda produkttypens namn.">{(f) => <Input id={f} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Notice>Finns inte produkten i listan kan demon inte föreslå någon kod. <button type="button" onClick={() => setTask(true)} className="font-medium text-cobalt-700 underline">Skapa en uppgift till tullspecialisten</button> i stället.</Notice>
          <div className="flex gap-2"><Button variant="accent" onClick={next}>Bekräfta och fortsätt</Button><Button onClick={() => st().resetClassify()}>Avbryt</Button></div>
        </div>
      </Card>
      {task && <TaskModal onClose={() => setTask(false)} />}
    </div>
  )
}
function QuestionPhase() {
  const c = useStore((s) => s.classify), ask = useStore((s) => s.settings.ai.askQuestions), run = useStore((s) => s.runClassify)
  const [edit, setEdit] = useState(false)
  const p = profileFor(c.profileId!), left = missingQuestions(p, c.answers)
  const demo = c.image === p.image && !!p.image
  const set = (k: string, v: string) => st().setClassify({ answers: { ...st().classify.answers, [k]: v }, detected: st().classify.detected.filter((x) => x !== k) })
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Card title={c.name} action={<Button size="sm" variant="ghost" onClick={() => setEdit(!edit)}>{edit ? 'Klar' : 'Ändra uppgifter'}</Button>}>{edit ? <ContextForm /> : <><Picture /><Observations /></>}</Card>
      <Card title="Följdfrågor" sub={left.length ? `${left.length} av ${p.questions.length} frågor återstår. Svaren avgör vilken kod som föreslås.` : 'Alla uppgifter finns. Analysen kan köras.'} action={demo && left.length > 0 && <Button size="sm" variant="ghost" onClick={() => st().setClassify({ answers: { ...p.preset, ...c.answers } })}>Fyll i exempelsvar</Button>}>
        <ol className="divide-y divide-line-2">
          {p.questions.map((x) => (
            <li key={x.id} className="py-4 first:pt-1">
              <fieldset><legend className="font-medium">{x.text}</legend><p className="mt-0.5 text-[13px] text-ink-3">{x.why}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">{x.options.map((o) => <button key={o} type="button" aria-pressed={c.answers[x.id] === o} onClick={() => set(x.id, o)} className={cls('h-9 rounded-lg border px-3.5 font-medium transition-colors', c.answers[x.id] === o ? 'border-cobalt-600 bg-cobalt-50 text-cobalt-700' : 'border-line bg-surface text-ink-2 hover:border-ink-3/60 hover:text-ink')}>{o}</button>)}{c.detected.includes(x.id) && <Badge tone="info">Utläst ur underlaget</Badge>}</div></fieldset>
            </li>
          ))}
        </ol>
        {!ask && left.length > 0 && <Notice tone="warn" className="mt-2">Följdfrågor är avstängda i inställningarna. Obesvarade frågor får vanliga antaganden, som du bör kontrollera.</Notice>}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4"><Button variant="accent" icon={ScanSearch} disabled={ask && left.length > 0} onClick={() => void run(ask ? undefined : { ...p.preset, ...c.answers })}>Analysera produkten</Button>{ask && left.length > 0 && <span className="text-[13px] text-ink-3">Besvara alla frågor för att fortsätta.</span>}</div>
      </Card>
    </div>
  )
}
function Analysing() {
  const step = useStore((s) => s.classify.step)
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Card title="Underlag"><Picture scanning /></Card>
      <Card title="Analysen pågår" sub="Lokal regelmodell i demoläge. Inga uppgifter skickas ut.">
        <Progress value={((step + 1) / CLASSIFY_STEPS.length) * 100} label="Analysens förlopp" />
        <ol className="mt-5 space-y-3.5" aria-live="polite">{CLASSIFY_STEPS.map((x, i) => <li key={x} className={cls('flex items-center gap-3', i > step ? 'text-ink-3' : '')}>{i < step ? <CircleCheck size={18} className="text-ok" aria-label="Klart" /> : i === step ? <LoaderCircle size={18} className="animate-spin text-cobalt-700" aria-label="Pågår" /> : <span className="mx-px size-4 rounded-full border border-line" aria-hidden />}<span className={i === step ? 'font-medium' : ''}>{x}</span></li>)}</ol>
      </Card>
    </div>
  )
}

function Result() {
  const s = useStore(), c = s.classify, r = c.result!, p = profileFor(c.profileId!)
  const [modal, setModal] = useState<'manual' | 'more' | 'approve' | null>(null)
  const final = c.override?.code ?? r.taric ?? r.code, t = tariff(final)
  const tone = r.confidence >= 85 ? 'ok' : r.confidence >= s.settings.ai.threshold - 15 ? 'warn' : 'err'
  const exportPdf = async () => {
    const answers = p.questions.filter((x) => c.answers[x.id]).map((x) => [x.text, c.answers[x.id]] as [string, string])
    download(`klassificering-${c.name.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-')}.pdf`, await classificationPdf({ name: c.name, image: imageUrl(c.image), origin: country(c.ctx.origin), from: country(c.ctx.from), to: country(c.ctx.to), direction: c.ctx.direction, result: r, override: c.override, answers, docs: p.docs, restrictions: p.restrictions, approved: c.done.approved ? `Godkänd internt av ${s.userName()}` : undefined }))
    s.toast('Underlaget är exporterat som PDF.')
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <div className="space-y-5"><Card title={c.name} action={<Button size="sm" variant="ghost" onClick={() => s.setClassify({ phase: 'questions' })}>Ändra svar</Button>}><Picture /><Observations /></Card>
        <Card title="Dokumentation och krav"><ul className="space-y-1.5">{p.docs.map((d) => <li key={d} className="flex gap-2"><FileText size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />{d}</li>)}</ul><h3 className="mt-4 mb-1 text-[13px] font-medium">Restriktioner och produktkrav</h3>{p.restrictions.map((x) => <p key={x} className="text-[13px] text-ink-2">{x}</p>)}</Card></div>
      <div className="min-w-0 space-y-5">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0"><p className="text-[13px] text-ink-3">{c.override ? 'Manuellt vald varukod' : 'Rekommenderad varukod'}</p><p className="tnum mt-0.5 text-[30px] leading-9 font-semibold tracking-[-0.01em]" data-testid="kod">{final ? <Code c={final} /> : 'Ingen kod kan föreslås'}</p><p className="mt-1 max-w-[62ch] text-ink-2">{t?.text}</p></div>
            <div className="w-44"><p className="flex justify-between text-[13px]"><span className="text-ink-3">Säkerhetsnivå</span><span className="tnum font-semibold">{r.confidence} %</span></p><div className="mt-1.5"><Progress value={r.confidence} tone={tone} label="Säkerhetsnivå" /></div><p className="mt-1.5 text-xs text-ink-3">Demovärde, inte uppmätt träffsäkerhet</p></div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">{([['HS, 6 siffror', code(final?.slice(0, 6))], ['KN, 8 siffror', code(final?.slice(0, 8))], ['TARIC, 10 siffror', final && final.length === 10 ? code(final) : c.ctx.direction === 'Export' ? 'Gäller inte export' : 'Fastställs i Tulltaxan'], ['Tullsats', !final ? '–' : c.ctx.direction === 'Export' ? 'Ingen exporttull i demon' : c.override || r.duty === t?.duty ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1">{rateText(final)}<RateBadge c={final} /></span> : duty(r.duty)]] as [string, ReactNode][]).map(([k, v]) => <div key={k} className="bg-surface px-3.5 py-2.5"><dt className="text-xs text-ink-3">{k}</dt><dd className="tnum font-medium">{v}</dd></div>)}</dl>
          {final && c.ctx.direction === 'Import' && <div className="mt-3"><RateSource c={final} origin={c.ctx.origin} /></div>}
          <div className="mt-4 space-y-2">
            {c.done.approved ? <Notice tone="ok" title="Godkänd internt">Beslutet är loggat med regelversion och tidpunkt. Det är inte ett myndighetsbeslut.</Notice> : r.needsHuman ? <Notice tone="warn" title="Kräver mänsklig bedömning">{r.specialist ?? 'Säkerheten ligger under gränsen i AI-inställningarna.'}</Notice> : <Notice title="AI-förslag, inte verifierat">Kontrollera koden i Tulltaxan innan du godkänner. Demons kodutdrag är begränsat.</Notice>}
            {c.override && <Notice title="Koden är vald manuellt">Motivering: {c.override.reason}</Notice>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="primary" icon={UserRoundCheck} disabled={!final || c.done.approved} onClick={() => setModal('approve')}>{c.done.approved ? 'Godkänd internt' : 'Godkänn internt'}</Button><Button icon={PencilLine} onClick={() => setModal('manual')}>Ändra manuellt</Button><Button icon={RefreshCw} onClick={() => setModal('more')}>Begär ytterligare analys</Button><Button icon={Send} disabled={c.done.sent} onClick={s.sendToSpecialist}>{c.done.sent ? 'Skickad till specialist' : 'Skicka till tullspecialist'}</Button><Button icon={Save} disabled={c.done.saved} onClick={() => s.saveClassification()}>{c.done.saved ? 'Sparad i registret' : 'Spara i registret'}</Button><Button icon={UploadCloud} disabled={!c.done.approved || c.done.synced} title={c.done.approved ? undefined : 'Koden måste godkännas först'} onClick={() => void s.syncClassification()}>{c.done.synced ? 'Synkad med Dynamics 365' : 'Synkronisera med Dynamics 365'}</Button><Button icon={FileDown} onClick={() => void exportPdf()}>Exportera PDF</Button>
          </div>
          {c.done.saved && c.productId && <p className="mt-3 text-[13px]"><Link to={`/produkter?produkt=${c.productId}`} className="font-medium text-cobalt-700 hover:underline">Öppna produkten i registret</Link></p>}
        </Card>
        {c.erp && <ErpPanel />}
        <Why />
      </div>
      {modal === 'manual' && <ManualModal onClose={() => setModal(null)} initial={final} />}
      {modal === 'more' && <MoreModal onClose={() => setModal(null)} p={p} />}
      <ConfirmModal open={modal === 'approve'} onClose={() => setModal(null)} title="Godkänn klassificeringen internt" confirm="Godkänn internt" check={s.settings.rules.humanReview ? 'Jag har granskat koden och ansvarar för beslutet' : undefined} text={<p>{c.name} får koden <span className="tnum font-medium text-ink">{code(final)}</span>. Registret uppdateras och beslutet loggas.</p>} onConfirm={s.approveClassification} />
    </div>
  )
}
const ORIGINS: { id: Origin; title: string; icon: LucideIcon; empty: string }[] = [
  { id: 'bild', title: 'Från bilden', icon: ImageUp, empty: 'Inget är hämtat från en bild.' },
  { id: 'register', title: 'Från produktregistret', icon: Database, empty: 'Produkten fanns inte i registret före analysen.' },
  { id: 'användare', title: 'Kompletterat av användaren', icon: UserRoundCheck, empty: 'Användaren har inte kompletterat något.' },
  { id: 'underlag', title: 'Från övrigt underlag', icon: FileText, empty: '' },
]
/** Förklaringen byggs av engine/explain.ts. Komponenten lägger inte till några egna påståenden. */
function Why() {
  const s = useStore(), c = s.classify, r = c.result!, p = profileFor(c.profileId!)
  const [open, setOpen] = useState(true)
  const product = s.product(c.productId)
  const x = useMemo(() => explain({ profile: p, answers: c.answers, detected: c.detected, assumed: c.assumed, imageKnown: !!p.image && c.image === p.image, ownImage: !!c.image && c.image !== p.image, product: product && product.source !== 'AI-klassificering' ? product : null, ctx: c.ctx, result: r, override: c.override }), [p, c.answers, c.detected, c.assumed, c.image, product, c.ctx, r, c.override])
  const H = ({ n, children, sub }: { n: number; children: ReactNode; sub?: string }) => <div className="mb-2.5 flex items-baseline gap-2.5"><span className="tnum flex size-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">{n}</span><div><h3 className="font-semibold">{children}</h3>{sub && <p className="text-[13px] text-ink-3">{sub}</p>}</div></div>
  const groups = ORIGINS.map((o) => ({ ...o, rows: x.properties.filter((q) => q.origin === o.id) })).filter((g) => g.rows.length || g.empty)
  const general = [...x.general, ...r.notes.filter((n) => !x.missing.includes(n))]
  return (
    <div data-testid="forklaring" className="scroll-mt-5"><Card pad={false}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5 text-left"><span className="text-[15px] font-semibold">Varför föreslås denna varukod?</span>{(c.override?.code ?? r.taric ?? r.code) && <span className="tnum rounded bg-canvas px-1.5 py-0.5 text-[13px] font-medium ring-1 ring-line">{code(c.override?.code ?? r.taric ?? r.code)}</span>}<Badge tone="warn">Simulerad analys</Badge><ChevronDown size={18} className={cls('ml-auto text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden /></button>
      {open && <div className="divide-y divide-line border-t border-line">
        <section className="px-5 py-4" aria-label="Identifierade produktegenskaper"><H n={1} sub="Varje uppgift visas med var den kommer ifrån.">Identifierade produktegenskaper</H>
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{groups.map((g) => <div key={g.id} data-origin={g.id} className="rounded-lg border border-line"><p className="flex items-center gap-2 border-b border-line-2 bg-canvas/60 px-3 py-2 text-[13px] font-medium"><g.icon size={15} className="text-cobalt-700" aria-hidden />{g.title}<span className="tnum ml-auto text-ink-3">{g.rows.length}</span></p>
            {g.rows.length ? <dl className="divide-y divide-line-2">{g.rows.map((q, i) => <div key={i} className="flex justify-between gap-3 px-3 py-1.5 text-[13px]"><dt className="text-ink-2">{q.label}</dt><dd className="text-right font-medium">{q.value}</dd></div>)}</dl> : <p className="px-3 py-2.5 text-[13px] text-ink-3">{g.id === 'bild' && c.image ? 'Demon tolkar inte egna bilder. Produkttypen valdes av användaren.' : g.empty}</p>}
            {g.id === 'bild' && g.rows.length > 0 && <p className="border-t border-line-2 px-3 py-1.5 text-xs text-ink-3">Exempelbild. Egenskaperna är inlagda i förväg och inte tolkade av en bildmodell.</p>}</div>)}</div></section>
        <section className="px-5 py-4" aria-label="Steg för steg genom tulltaxan"><H n={2} sub="Från kapitel till fullständigt nummer. Lydelserna är förkortade.">Steg för steg genom tulltaxan</H>
          {x.levels.length ? <ol>{x.levels.map((l, i) => <li key={l.name} className="relative flex gap-3.5 pb-4 last:pb-0">{i < x.levels.length - 1 && <span className="absolute top-6 bottom-0 left-[9px] w-px bg-line" aria-hidden />}<span className={cls('relative mt-0.5 flex size-[19px] shrink-0 items-center justify-center rounded-full border-2', l.code ? 'border-cobalt-600 bg-cobalt-600 text-on-accent' : 'border-line bg-surface')} aria-hidden>{l.code && <Check size={11} strokeWidth={3} />}</span>
            <div className="min-w-0 flex-1"><p className="flex flex-wrap items-baseline gap-x-2.5"><span className="text-xs text-ink-3">{l.name}, {l.digits} siffror</span><span className="tnum font-semibold">{levelCode(l) ?? 'Inte fastställt'}</span></p>{l.text ? <p className="text-ink-2">{l.text}</p> : l.code && l.name !== 'HS-undernummer' && l.name !== 'TARIC-nummer' && <p className="text-[13px] text-ink-3">Lydelsen ingår inte i demoutdraget.</p>}{l.pending && <p className="text-[13px] text-warn">{l.pending}</p>}
              {l.why.length > 0 && <ul className="mt-1 space-y-0.5 text-[13px]">{l.why.map((w) => <li key={w} className="flex gap-2"><span className="mt-[7px] size-1 shrink-0 rounded-full bg-ink-3" aria-hidden />{w}</li>)}</ul>}</div></li>)}</ol> : <p className="text-ink-2">Ingen kod kunde föreslås, så det finns ingen väg att visa.</p>}
          {general.length > 0 && <div className="mt-3 rounded-lg bg-canvas px-3 py-2.5 text-[13px] text-ink-2"><p className="font-medium text-ink">Gäller hela bedömningen</p><ul className="mt-1 space-y-1">{general.map((g) => <li key={g}>{g}</li>)}</ul></div>}</section>
        {s.settings.ai.showAlternatives && <section className="px-5 py-4" aria-label="Alternativa varukoder"><H n={3} sub="Koder som ligger nära och varför de inte föreslås.">Alternativ som valts bort</H>
          {x.rejected.length ? <ul className="divide-y divide-line-2 rounded-lg border border-line">{x.rejected.map((a) => <li key={a.code} className="grid gap-x-4 gap-y-0.5 px-3 py-2.5 sm:grid-cols-[110px_1fr]"><Code c={a.code} className="font-semibold" /><div className="min-w-0"><p>{a.text ?? 'Lydelsen ingår inte i demoutdraget.'}</p><p className="text-[13px] text-ink-2">{a.why}</p></div></li>)}</ul> : <p className="text-[13px] text-ink-2">Regelträdet har inga närliggande alternativ för den här produkttypen.</p>}</section>}
        <section className="px-5 py-4" aria-label="Information som saknas"><H n={s.settings.ai.showAlternatives ? 4 : 3} sub="Det här behöver en människa kontrollera eller komplettera.">Det här saknas fortfarande</H>
          <ul className="space-y-1.5">{x.missing.map((m) => <li key={m} className="flex gap-2.5"><CircleHelp size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />{m}</li>)}</ul></section>
        <section className="px-5 py-4" aria-label="Källor"><H n={s.settings.ai.showAlternatives ? 5 : 4} sub={`Offentliga källor att kontrollera förslaget mot. ${TARIFF_DATA.source ? 'Bara tullsatsen är hämtad, ur TARIC.' : 'Demon har inte hämtat något från dem.'}`}>Källhänvisningar</H>
          <ul className="space-y-1">{x.sources.map((q) => <li key={q.label}>{q.url ? <a href={q.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt-700 hover:underline">{q.label}<ExternalLink size={13} aria-hidden /></a> : q.label}</li>)}</ul></section>
      </div>}
    </Card></div>
  )
}
/** Öppnas när en klassificering godkänns. Vänster sida är det affärssystemet har, höger sida det ClearPort skriver tillbaka. */
function ErpPanel() {
  const s = useStore(), c = s.classify, e = c.erp!, p = s.product(c.productId)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { reveal(box.current) }, [])
  if (!p) return null
  const rows: [string, string, string][] = [
    ['Artikelnummer', e.before.sku, p.sku], ['Benämning', e.before.name, p.name], ['Varukod', e.before.code ? code(e.before.code) : 'Saknas', code(p.code)],
    ['Tullsats', e.before.code ? duty(e.before.duty) : 'Saknas', duty(p.duty)], ['Material', e.before.material ?? 'Saknas', p.material ?? 'Saknas'], ['Ursprungsland', e.before.origin ? country(e.before.origin) : 'Saknas', country(p.origin)],
    ['Klassificering granskad', e.before.checked ? date(e.before.checked) : 'Inte granskad', `${date(p.lastChecked)}, ${s.userName()}`],
  ]
  const changed = rows.filter(([, a, b]) => a !== b).length, done = e.phase === 'done', cur = e.phase === 'current'
  const Col = ({ title, sub, side }: { title: string; sub: string; side: 1 | 2 }) => <div className="min-w-0 flex-1 overflow-hidden rounded-lg border border-line" data-testid={side === 1 ? 'erp-fore' : 'erp-efter'}><div className="border-b border-line bg-canvas/60 px-3.5 py-2"><p className="font-medium">{title}</p><p className="text-xs text-ink-3">{sub}</p></div>
    <dl className="divide-y divide-line-2">{rows.map((r) => { const diff = r[1] !== r[2]; return <div key={r[0]} data-changed={diff && side === 2 ? '' : undefined} className={cls('flex min-h-[52px] flex-col justify-center px-3.5 py-1.5', diff && side === 2 && 'bg-cobalt-50')}><dt className="text-xs text-ink-3">{r[0]}{diff && side === 2 && <span className="ml-2 font-medium text-cobalt-700">Ändrad</span>}</dt><dd className={cls('tnum truncate', diff && side === 2 && 'font-medium', diff && side === 1 && r[side] === 'Saknas' && 'text-ink-3')} title={r[side]}>{r[side]}</dd></div> })}</dl></div>
  return (
    <div ref={box} className="scroll-mt-4"><Card className="animate-rise" title="Uppdatering till Microsoft Dynamics 365" sub={cur ? 'Affärssystemet har redan den här varukoden.' : `${changed} ${changed === 1 ? 'fält ändras' : 'fält ändras'} när den godkända klassificeringen skrivs tillbaka.`} action={<Badge tone="warn">Simulerad integration</Badge>}>
      <div className="flex flex-col gap-3 md:flex-row"><Col side={1} title="I affärssystemet" sub="Artikeln före uppdateringen" /><Col side={2} title="I ClearPort" sub="Kompletterad och godkänd internt" /></div>
      {(e.phase === 'running' || done) && <ol className="mt-4 grid gap-x-5 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3 min-[1700px]:grid-cols-5" aria-live="polite" data-testid="erp-steg">{ERP_SYNC_STEPS.map((x, i) => { const ok = done || i < e.step; return <li key={x} className={cls('flex items-center gap-2 text-[13px]', !ok && i > e.step && 'text-ink-3', i === e.step && !done && 'font-medium')}>{ok ? <CircleCheck size={16} className="shrink-0 text-ok" aria-label="Klart" /> : i === e.step ? <LoaderCircle size={16} className="shrink-0 animate-spin text-cobalt-700" aria-label="Pågår" /> : <span className="size-4 shrink-0 rounded-full border border-line" aria-hidden />}{x}</li> })}</ol>}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        {done || cur ? <><p className="flex items-center gap-2 font-medium text-ok"><CircleCheck size={18} aria-hidden />{done ? 'Synkronisering genomförd' : 'Redan synkroniserad'}</p><p className="text-[13px] text-ink-2">{done ? 'Produktregistret är uppdaterat och händelsen finns i historiken. Ingen data har lämnat webbläsaren.' : 'Ingen ny registrering görs.'}</p><Link to={`/produkter?produkt=${p.id}`} className="ml-auto font-medium text-cobalt-700 hover:underline">Öppna produkten i registret</Link></>
          : <><Button variant="accent" icon={e.phase === 'running' ? undefined : UploadCloud} disabled={e.phase === 'running'} onClick={() => void s.syncClassification()}>{e.phase === 'running' && <LoaderCircle size={16} className="animate-spin" aria-hidden />}{e.phase === 'running' ? 'Synkroniserar' : 'Synkronisera med Dynamics 365'}</Button><p className="text-[13px] text-ink-3">Anslutningen är simulerad och fungerar utan internet.</p></>}
      </div>
    </Card></div>
  )
}
function ManualModal({ onClose, initial }: { onClose: () => void; initial: string | null }) {
  const [v, setV] = useState(code(initial).replace('–', '')), [reason, setReason] = useState(''), [err, setErr] = useState<{ v?: string; r?: string }>({})
  const raw = v.replace(/\s/g, ''), t = tariff(raw)
  const near = Object.entries(TARIFF).filter(([k, x]) => k.length === 8 && !x.retired && (k.startsWith(raw.slice(0, 4)) && raw.length >= 4)).slice(0, 6)
  const save = () => {
    const e: typeof err = {}
    if (!/^\d{8}(\d{2})?$/.test(raw)) e.v = 'Ange 8 siffror (KN) eller 10 siffror (TARIC).'
    else if (t?.retired) e.v = 'Numret har upphört och kan inte användas.'
    if (reason.trim().length < 5) e.r = 'Motivera ändringen kort. Motiveringen sparas i historiken.'
    setErr(e)
    if (e.v || e.r) return
    const s = st(), c = s.classify
    s.setClassify({ override: { code: raw, reason: reason.trim() }, done: { ...c.done, approved: false, synced: false } })
    s.log({ area: 'Klassificering', action: 'AI-förslag ändrat', object: c.name, link: '/klassificering', before: code(c.result?.taric ?? c.result?.code), after: code(raw), ai: `${code(c.result?.code)} (${c.result?.confidence} %)`, decision: `Ändrad av människa: ${reason.trim()}` })
    s.toast('Koden är ändrad. Den behöver fortfarande godkännas.'); onClose()
  }
  return (
    <Modal open onClose={onClose} title="Ändra varukod manuellt" footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" onClick={save}>Spara ändringen</Button></>}>
      <div className="space-y-4"><Field label="Varukod" error={err.v} hint={raw.length >= 8 ? (t ? t.text : 'Koden finns inte i demoutdraget och måste kontrolleras i Tulltaxan.') : undefined}>{(id) => <Input id={id} data-autofocus value={v} inputMode="numeric" onChange={(e) => setV(e.target.value)} />}</Field>
        {near.length > 0 && <div><p className="mb-1.5 text-[13px] text-ink-3">Koder i samma rubrik</p><div className="flex flex-col gap-1">{near.map(([k, x]) => <button key={k} type="button" onClick={() => setV(code(k))} className="flex gap-3 rounded-lg border border-line px-3 py-1.5 text-left text-[13px] hover:bg-canvas"><span className="tnum font-medium whitespace-nowrap">{code(k)}</span><span className="text-ink-2">{x.text}</span></button>)}</div></div>}
        <Field label="Motivering" error={err.r}>{(id) => <Textarea id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div>
    </Modal>
  )
}
function MoreModal({ onClose, p }: { onClose: () => void; p: Profile }) {
  const [t, setT] = useState('')
  const run = () => {
    const s = st(), found = detectAnswers(p, t), old = s.classify.answers
    const changed = Object.entries(found).filter(([k, v]) => old[k] !== v)
    s.setClassify({ sourceText: `${s.classify.sourceText} ${t}`, detected: [...new Set([...s.classify.detected, ...Object.keys(found)])] })
    onClose()
    if (!changed.length) { s.toast('Texten innehöll inga nya uppgifter som påverkar koden. Kontrollera svaren.', 'info'); return s.setClassify({ phase: 'questions' }) }
    s.toast(`${changed.length} ${changed.length === 1 ? 'uppgift' : 'uppgifter'} uppdaterades. Analysen körs om.`, 'info')
    void s.runClassify(found)
  }
  return <Modal open onClose={onClose} title="Begär ytterligare analys" footer={<><Button onClick={onClose}>Avbryt</Button><Button variant="primary" disabled={!t.trim()} onClick={run}>Kör analysen igen</Button></>}><Field label="Nya uppgifter" hint={`Till exempel svar på: ${p.questions[0].text.toLowerCase()}`}>{(id) => <Textarea id={id} data-autofocus value={t} onChange={(e) => setT(e.target.value)} className="min-h-28" />}</Field></Modal>
}
