import { Camera, Check, ChevronDown, CircleCheck, Database, ExternalLink, FileDown, FileSpreadsheet, FileText, ImageUp, Link2, LoaderCircle, PencilLine, RefreshCw, Save, ScanSearch, Send, Text, UploadCloud, UserRoundCheck, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { COUNTRIES, country, tariff, TARIFF } from '@/data/nomenclature'
import { CATEGORIES, FAMILIES } from '@/data/products'
import type { Product } from '@/data/types'
import { detectAnswers, identify, missingQuestions, PROFILES, type Profile } from '@/engine/classify'
import { profileFor } from '@/engine/profiles'
import { readPdf } from '@/lib/extract'
import { download, readTable } from '@/lib/files'
import { cls, code, duty, num } from '@/lib/format'
import { classificationPdf } from '@/lib/pdf'
import { classifier } from '@/services/demo'
import { CLASSIFY_STEPS, type Method, useStore } from '@/store/store'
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
        {['Underlag', 'Följdfrågor', 'Analys', 'Förslag och beslut'].map((x, i) => <li key={x} aria-current={i === stage ? 'step' : undefined} className={cls('flex items-center gap-2', i === stage ? 'font-medium text-ink' : 'text-ink-3')}><span className={cls('tnum flex size-5 items-center justify-center rounded-full text-[11px] font-semibold', i < stage ? 'bg-ok text-white' : i === stage ? 'bg-cobalt-600 text-white' : 'bg-line text-ink-2')}>{i < stage ? <Check size={12} aria-hidden /> : i + 1}</span>{x}</li>)}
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

function InputPhase() {
  const c = useStore((s) => s.classify), setClassify = useStore((s) => s.setClassify)
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        <Card pad={false}>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-t-card border-b border-line bg-line sm:grid-cols-4 lg:grid-cols-7" role="group" aria-label="Välj underlag">
            {METHODS.map((m) => <button key={m.id} type="button" aria-pressed={c.method === m.id} onClick={() => setClassify({ method: m.id })} className={cls('flex min-h-20 flex-col items-start justify-between gap-2 bg-white p-3 text-left text-[13px] leading-4 font-medium transition-colors last:max-sm:col-span-2', c.method === m.id ? 'bg-cobalt-50 text-cobalt-700 shadow-[inset_0_-2px_0_var(--color-cobalt-600)]' : 'text-ink-2 hover:bg-canvas')}><m.icon size={18} strokeWidth={1.8} aria-hidden />{m.label}</button>)}
          </div>
          <div className="p-5"><MethodInput method={c.method} /></div>
        </Card>
        <Card title="Exempelprodukter" sub="Tio produkter med färdiga bilder. Svaren på följdfrågorna påverkar resultatet.">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{PROFILES.map((p) => <li key={p.id}><button type="button" onClick={() => pickDemo(p)} className="group block w-full overflow-hidden rounded-lg border border-line text-left transition-colors hover:border-cobalt-600"><img src={imageUrl(p.image, true)} alt="" width={160} height={120} className="aspect-[4/3] w-full bg-canvas object-cover" /><span className="block border-t border-line px-2.5 py-2 text-[13px] leading-4 font-medium group-hover:text-cobalt-700">{p.name}</span></button></li>)}</ul>
        </Card>
      </div>
      <Card title="Uppgifter om varan" sub="Fyll i det du vet. Resten kan läsas ur underlaget."><ContextForm /></Card>
    </div>
  )
}
function ContextForm() {
  const c = useStore((s) => s.classify), set = (p: Partial<typeof c.ctx>) => st().setClassify({ ctx: { ...st().classify.ctx, ...p } })
  const opts = Object.entries(COUNTRIES).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)
  return (
    <div className="space-y-4">
      <Segmented label="Import eller export" value={c.ctx.direction} onChange={(d) => { if (d !== c.ctx.direction) set({ direction: d, from: c.ctx.to, to: c.ctx.from }) }} options={[{ id: 'Import', label: 'Import' }, { id: 'Export', label: 'Export' }]} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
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
      {known && !scanning && p.hotspots.map((h, i) => <span key={h.label} style={{ left: `${h.x}%`, top: `${h.y}%` }} className="tnum absolute flex size-6 -translate-1/2 items-center justify-center rounded-full border-2 border-white bg-cobalt-600 text-[11px] font-semibold text-white shadow-pop" title={h.label}>{i + 1}</span>)}
      {scanning && <span className="absolute inset-x-0 h-0.5 animate-scanline bg-cobalt-500 shadow-[0_0_0_3px_rgb(36_87_230/0.15)]" aria-hidden />}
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
                <div className="mt-2.5 flex flex-wrap items-center gap-2">{x.options.map((o) => <button key={o} type="button" aria-pressed={c.answers[x.id] === o} onClick={() => set(x.id, o)} className={cls('h-9 rounded-lg border px-3.5 font-medium transition-colors', c.answers[x.id] === o ? 'border-cobalt-600 bg-cobalt-50 text-cobalt-700' : 'border-line bg-white text-ink-2 hover:border-ink-3/60 hover:text-ink')}>{o}</button>)}{c.detected.includes(x.id) && <Badge tone="info">Utläst ur underlaget</Badge>}</div></fieldset>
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
        <ol className="mt-5 space-y-3.5" aria-live="polite">{CLASSIFY_STEPS.map((x, i) => <li key={x} className={cls('flex items-center gap-3', i > step ? 'text-ink-3' : '')}>{i < step ? <CircleCheck size={18} className="text-ok" aria-label="Klart" /> : i === step ? <LoaderCircle size={18} className="animate-spin text-cobalt-600" aria-label="Pågår" /> : <span className="mx-px size-4 rounded-full border border-line" aria-hidden />}<span className={i === step ? 'font-medium' : ''}>{x}</span></li>)}</ol>
      </Card>
    </div>
  )
}

function Result() {
  const s = useStore(), c = s.classify, r = c.result!, p = profileFor(c.profileId!)
  const [why, setWhy] = useState(true), [modal, setModal] = useState<'manual' | 'more' | 'approve' | null>(null)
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
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">{([['HS, 6 siffror', code(final?.slice(0, 6))], ['KN, 8 siffror', code(final?.slice(0, 8))], ['TARIC, 10 siffror', final && final.length === 10 ? code(final) : c.ctx.direction === 'Export' ? 'Gäller inte export' : 'Fastställs i Tulltaxan'], ['Indikativ tullsats', final ? (c.ctx.direction === 'Export' ? 'Ingen exporttull i demon' : c.override ? duty(t?.duty) : duty(r.duty)) : '–']] as const).map(([k, v]) => <div key={k} className="bg-white px-3.5 py-2.5"><dt className="text-xs text-ink-3">{k}</dt><dd className="tnum font-medium">{v}</dd></div>)}</dl>
          <div className="mt-4 space-y-2">
            {c.done.approved ? <Notice tone="ok" title="Godkänd internt">Beslutet är loggat med regelversion och tidpunkt. Det är inte ett myndighetsbeslut.</Notice> : r.needsHuman ? <Notice tone="warn" title="Kräver mänsklig bedömning">{r.specialist ?? 'Säkerheten ligger under gränsen i AI-inställningarna.'}</Notice> : <Notice title="AI-förslag, inte verifierat">Kontrollera koden i Tulltaxan innan du godkänner. Demons kodutdrag är begränsat.</Notice>}
            {c.override && <Notice title="Koden är vald manuellt">Motivering: {c.override.reason}</Notice>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="primary" icon={UserRoundCheck} disabled={!final || c.done.approved} onClick={() => setModal('approve')}>{c.done.approved ? 'Godkänd internt' : 'Godkänn internt'}</Button><Button icon={PencilLine} onClick={() => setModal('manual')}>Ändra manuellt</Button><Button icon={RefreshCw} onClick={() => setModal('more')}>Begär ytterligare analys</Button><Button icon={Send} disabled={c.done.sent} onClick={s.sendToSpecialist}>{c.done.sent ? 'Skickad till specialist' : 'Skicka till tullspecialist'}</Button><Button icon={Save} disabled={c.done.saved} onClick={() => s.saveClassification()}>{c.done.saved ? 'Sparad i registret' : 'Spara i registret'}</Button><Button icon={UploadCloud} disabled={!c.done.approved || c.done.synced} title={c.done.approved ? undefined : 'Koden måste godkännas först'} onClick={s.syncClassification}>{c.done.synced ? 'Synkad med ERP' : 'Synkronisera till ERP'}</Button><Button icon={FileDown} onClick={() => void exportPdf()}>Exportera PDF</Button>
          </div>
          {c.done.saved && c.productId && <p className="mt-3 text-[13px]"><Link to={`/produkter?produkt=${c.productId}`} className="font-medium text-cobalt-700 hover:underline">Öppna produkten i registret</Link></p>}
        </Card>
        <Card pad={false}><button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="flex w-full items-center justify-between px-5 py-3.5 text-left text-[15px] font-semibold">Varför föreslås denna varukod?<ChevronDown size={18} className={cls('text-ink-3 transition-transform', why && 'rotate-180')} aria-hidden /></button>
          {why && <div className="space-y-4 border-t border-line px-5 py-4"><ol className="space-y-2">{r.reasons.map((x, i) => <li key={x} className="flex gap-3"><span className="tnum text-ink-3">{i + 1}</span>{x}</li>)}</ol>{r.notes.length > 0 && <div><h3 className="mb-1 text-[13px] font-medium">Att tänka på</h3><ul className="space-y-1 text-[13px] text-ink-2">{r.notes.map((x) => <li key={x}>{x}</li>)}</ul></div>}
            <div><h3 className="mb-1 text-[13px] font-medium">Källor att kontrollera mot</h3><ul className="space-y-1">{r.sources.map((x) => <li key={x.label}>{x.url ? <a href={x.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt-700 hover:underline">{x.label}<ExternalLink size={13} aria-hidden /></a> : x.label}</li>)}</ul></div></div>}</Card>
        {s.settings.ai.showAlternatives && r.alternatives.length > 0 && <Card title="Alternativa varukoder" pad={false}><Table><thead><tr><Th>Varukod</Th><Th>Beskrivning</Th><Th>Gäller</Th><Th right>Tullsats</Th></tr></thead><tbody>{r.alternatives.map((a) => <tr key={a.code}><Td><Code c={a.code} className="font-medium" /></Td><Td>{tariff(a.code)?.text}</Td><Td className="text-ink-2">{a.when}</Td><Td right className="whitespace-nowrap">{duty(tariff(a.code)?.duty)}</Td></tr>)}</tbody></Table></Card>}
      </div>
      {modal === 'manual' && <ManualModal onClose={() => setModal(null)} initial={final} />}
      {modal === 'more' && <MoreModal onClose={() => setModal(null)} p={p} />}
      <ConfirmModal open={modal === 'approve'} onClose={() => setModal(null)} title="Godkänn klassificeringen internt" confirm="Godkänn internt" check={s.settings.rules.humanReview ? 'Jag har granskat koden och ansvarar för beslutet' : undefined} text={<p>{c.name} får koden <span className="tnum font-medium text-ink">{code(final)}</span>. Registret uppdateras och beslutet loggas.</p>} onConfirm={s.approveClassification} />
    </div>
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
