import { delMany, get as idbGet, keys as idbKeys, set as idbSet } from 'idb-keyval'
import { create } from 'zustand'
import { kn8, RULE_VERSION, tariff } from '@/data/nomenclature'
import { party } from '@/data/parties'
import { FAMILY, generateProducts } from '@/data/products'
import { affects, REGULATIONS, SCENARIO_REG } from '@/data/regulations'
import { demoShipment, generateShipments, isActive, statusFromFindings } from '@/data/shipments'
import { type Integration, seedAudit, seedComments, seedIntegrations, seedNotifications, seedSettings, seedTasks, type Settings } from '@/data/seed'
import type { AuditEntry, Baseline, Check, Comment, DocLine, DocRecord, DocType, FieldKey, Finding, FreightBooking, Notification, Permission, Product, ProductStatus, Regulation, Shipment, ShipmentStatus, Task } from '@/data/types'
import { type Answers, type Classification, detectAnswers, type Profile } from '@/engine/classify'
import { profileFor } from '@/engine/profiles'
import { activeDocs, buildDocs, correctedVersion, creatable, DEMO_SHIPMENT, DOC, createdDocs, docsFromFacts, docTitle, type Facts, FIELD, openFindings, patchDoc, requiredDocs, weightOf } from '@/engine/documents'
import { checkProduct, suggestFor } from '@/engine/productCheck'
import { ROI_DEFAULT, type RoiInput } from '@/engine/roi'
import { DEMO_TODAY, nowIso } from '@/lib/date'
import { code as fmt, num, parseNumber, setDisplayCurrency } from '@/lib/format'
import { activeBooking, bookingBlockers, bookingRequest, formErrors, type FreightForm } from '@/engine/freight'
import { classifier, dynamics, reviewer } from '@/services/demo'
import { freight } from '@/services/freight'

export const CUSTOM = 'EGEN'
export const REVIEW_STEPS = ['Laddar upp dokument', 'Identifierar dokumenttyper', 'Extraherar information', 'Jämför dokumenten', 'Kontrollerar mot produktregistret', 'Kontrollerar mot relevanta regler', 'Sammanställer resultatet']
export const CLASSIFY_STEPS = ['Identifierar produkten', 'Analyserar material och funktion', 'Söker i Tulltaxan (demoutdrag)', 'Jämför möjliga varukoder', 'Kontrollerar relevanta bestämmelser', 'Genererar klassificeringsförslag']
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export type Method = 'camera' | 'image' | 'text' | 'pdf' | 'link' | 'file' | 'erp'
export interface ClassifySession {
  method: Method
  phase: 'input' | 'confirm' | 'questions' | 'analysing' | 'result'
  profileId: string | null
  image?: string
  imageFacts?: string
  sourceText: string
  sourceName?: string
  name: string
  ctx: { direction: 'Import' | 'Export'; origin: string; from: string; to: string; category: string; material: string; usage: string }
  answers: Answers
  detected: string[]
  step: number
  result: Classification | null
  override?: { code: string; reason: string }
  productId?: string
  done: { approved?: boolean; saved?: boolean; synced?: boolean; sent?: boolean }
  run: number
  /** Följdfrågor som analysen besvarade med ett antagande i stället för användaren. */
  assumed: string[]
  /** Jämförelsen mot affärssystemet som öppnas när en klassificering godkänns. */
  erp?: { before: ErpRecord; phase: 'review' | 'running' | 'done' | 'current'; step: number }
}
/** Det som affärssystemet (simulerat) har om artikeln innan ClearPort skriver tillbaka. */
export interface ErpRecord { sku: string; name: string; code: string | null; duty: number | null; material: string | null; origin: string | null; checked: string | null }
export const ERP_SYNC_STEPS = ['Validerar produktinformation', 'Kontrollerar artikelnummer', 'Uppdaterar varukod', 'Registrerar granskningshistorik', 'Synkronisering genomförd']
export interface ReviewSession { shipmentId: string; phase: 'idle' | 'running' | 'done'; step: number; checks: Check[]; selected: string | null; previous: number | null; run: number }
export interface Scan { phase: 'idle' | 'running' | 'done'; progress: number; total: number; found: Partial<Record<ProductStatus, number>>; scope: 'register' | 'erp' }
export interface Toast { id: string; text: string; kind: 'ok' | 'fel' | 'info' }
export interface Counts { total: number; Verifierad: number; review: number; missing: number; byStatus: Record<ProductStatus, number>; noMaterial: number }

const emptyCtx = (): ClassifySession['ctx'] => ({ direction: 'Import', origin: 'CN', from: 'CN', to: 'SE', category: '', material: '', usage: '' })
export const newClassify = (method: Method = 'image'): ClassifySession => ({ method, phase: 'input', profileId: null, sourceText: '', name: '', ctx: emptyCtx(), answers: {}, detected: [], step: 0, result: null, done: {}, run: 0, assumed: [] })
const newReview = (id = DEMO_SHIPMENT): ReviewSession => ({ shipmentId: id, phase: 'idle', step: 0, checks: [], selected: null, previous: null, run: 0 })

const countProducts = (ps: Product[]): Counts => {
  const byStatus: Record<ProductStatus, number> = { Verifierad: 0, 'Behöver granskas': 0, 'Saknar varukod': 0, 'Inaktuell varukod': 0, 'Möjlig felklassificering': 0, 'Väntar på komplettering': 0 }
  let noMaterial = 0
  for (const p of ps) { byStatus[p.status]++; if (!p.material) noMaterial++ }
  return { total: ps.length, Verifierad: byStatus.Verifierad, missing: byStatus['Saknar varukod'], review: ps.length - byStatus.Verifierad - byStatus['Saknar varukod'], byStatus, noMaterial }
}

interface Data {
  products: Product[]; index: Map<string, number>; counts: Counts; dirty: Set<string>
  shipments: Shipment[]; docs: Record<string, DocRecord[]>; customFindings: Finding[]
  /** Alla avvikelser som har identifierats per försändelse, även de som sedan har rättats. */
  baselines: Record<string, Baseline[]>
  /** Fraktbokningar per försändelse, senaste sist. Avbokade ligger kvar. */
  bookings: Record<string, FreightBooking[]>
  regs: Regulation[]; tasks: Task[]; notifications: Notification[]; audit: AuditEntry[]; comments: Comment[]
  integrations: Integration[]; settings: Settings; roi: RoiInput
  live: { docs: number; classifications: number; errors: number; shipments: number }
  userId: string; unit: 'Alla' | 'Göteborg' | 'Stockholm'
}
interface Actions {
  toast: (text: string, kind?: Toast['kind']) => void
  dismiss: (id: string) => void
  can: (p: Permission) => boolean
  guard: (p: Permission) => boolean
  userName: () => string
  log: (e: Omit<AuditEntry, 'id' | 'at' | 'user' | 'ruleVersion'> & { user?: string }) => void
  notify: (n: Omit<Notification, 'id' | 'at' | 'read'>) => void
  readNotifications: (id?: string) => void
  addComment: (ref: string, text: string) => void
  addTask: (t: Omit<Task, 'id' | 'createdAt' | 'status'>) => void
  updateTask: (id: string, patch: Partial<Task>) => void
  product: (id?: string) => Product | undefined
  shipment: (id?: string) => Shipment | undefined
  linesOf: (s: Shipment) => Product[]
  docsOf: (id: string) => DocRecord[]
  patchProducts: (ids: string[], fn: (p: Product) => Product) => void
  addProducts: (ps: Product[]) => void
  editProduct: (id: string, patch: Partial<Product>) => void
  approveProducts: (ids: string[], codeOverride?: string) => number
  suggestProducts: (ids: string[]) => number
  syncProducts: (ids: string[]) => boolean
  scan: (scope?: Scan['scope']) => Promise<void>
  closeScan: () => void
  importErp: () => Promise<Product[]>
  patchShipment: (id: string, patch: Partial<Shipment>) => void
  createShipment: (s: Omit<Shipment, 'id' | 'findings' | 'reviewed' | 'runs' | 'inject' | 'status'>) => string
  approveShipment: (id: string) => boolean
  advanceShipment: (id: string, to: ShipmentStatus) => void
  setReview: (p: Partial<ReviewSession>) => void
  openReview: (id: string) => void
  addDocs: (id: string, docs: DocRecord[]) => void
  updateDocFields: (shipmentId: string, docId: string, fields: DocRecord['fields'], type?: DocType, lines?: DocLine[], open?: string[], derived?: FieldKey[], extra?: number) => void
  removeDoc: (shipmentId: string, docId: string) => void
  loadDemoDocs: () => void
  loadCorrected: () => void
  runReview: (fast?: boolean) => Promise<void>
  findingsOf: (id: string) => Finding[]
  setFinding: (shipmentId: string, findingId: string, patch: Partial<Finding>) => void
  createDraft: (shipmentId: string, finding: Finding, values: { type: DocType; field: FieldKey; value: string }[]) => void
  approveDraft: (shipmentId: string, docId: string) => void
  /** Inför samma värde i alla berörda dokument som nya, godkända versioner och granskar om. */
  unifyField: (shipmentId: string, finding: Finding, values: { type: DocType; field: FieldKey; value: string }[]) => Promise<void>
  createDocs: (shipmentId: string, facts: Facts, types: DocType[]) => Promise<void>
  /** Bokar frakten hos vald transportör. Sant när bokningen är registrerad. */
  bookFreight: (shipmentId: string, form: FreightForm) => Promise<boolean>
  cancelFreight: (shipmentId: string) => Promise<void>
  requestCompletion: (shipmentId: string, finding: Finding) => void
  publishRegulation: () => void
  flagRegulation: (id: string) => number
  approveRegulation: (id: string, ids: string[]) => void
  assignRegulation: (id: string, userId: string) => void
  setIntegration: (id: string, patch: Partial<Integration>) => void
  updateSettings: (fn: (s: Settings) => Settings, what: string, before?: string, after?: string) => void
  setRoi: (p: Partial<RoiInput>) => void
  setUser: (id: string) => void
  setUnit: (u: Data['unit']) => void
  setClassify: (p: Partial<ClassifySession>) => void
  resetClassify: (m?: Method) => void
  chooseProfile: (id: string, extra?: Partial<ClassifySession>) => void
  classifyProduct: (p: Product) => void
  runClassify: (answers?: Answers) => Promise<void>
  approveClassification: () => void
  saveClassification: (silent?: boolean) => string | null
  syncClassification: () => Promise<void>
  sendToSpecialist: () => void
  prepareScenario: (n: number) => void
  leaveScenario: (n: number | null) => void
  reset: () => Promise<void>
  hydrate: () => Promise<void>
}
export interface State extends Data, Actions {
  ready: boolean
  toasts: Toast[]
  classify: ClassifySession
  review: ReviewSession
  registryScan: Scan
  /** `max` är det sista steg som har körts. `routes` minns var varje steg slutade, så att det går att bläddra tillbaka utan att köra om något. */
  demo: { open: boolean; scenario: number | null; step: number; startedAt: number; busy: boolean; max?: number; routes?: Record<number, string>; pausedAt?: number | null }
  assistantOpen: boolean
}

function seed(): Data {
  const products = generateProducts()
  return {
    products, index: new Map(products.map((p, i) => [p.id, i])), counts: countProducts(products), dirty: new Set(),
    shipments: generateShipments(products), docs: {}, customFindings: [], baselines: {}, bookings: {}, regs: structuredClone(REGULATIONS), tasks: seedTasks(), notifications: seedNotifications(), audit: seedAudit(), comments: seedComments(),
    integrations: seedIntegrations(), settings: seedSettings(), roi: { ...ROI_DEFAULT }, live: { docs: 0, classifications: 0, errors: 0, shipments: 0 }, userId: 'U1', unit: 'Alla',
  }
}
const KEY = 'clearport-demo-v2'
const without = <T,>(o: Record<string, T>, k: string) => { const n = { ...o }; delete n[k]; return n }
const toBaseline = (f: Finding): Baseline => ({
  id: f.id, title: f.title, severity: f.severity, label: f.missing ? 'Dokument' : f.refs[0] ? FIELD[f.refs[0].field].sv : 'Uppgift', registry: f.registry,
  before: f.missing ? [{ source: DOC[f.missing].sv, value: 'Saknas', deviates: true }] : f.refs.map((r) => ({ source: DOC[r.type].sv, value: r.value || 'Saknas', deviates: r.deviates, type: r.type, field: r.field })),
})
/** Lägger till nya avvikelser i listan. Eftervärden läses om från de aktuella dokumenten vid varje granskning. */
export function trackBaseline(prev: Baseline[], found: Finding[], docs: DocRecord[]): Baseline[] {
  const base = prev.map((b) => (found.some((f) => f.id === b.id) ? { ...b, after: undefined } : b))
  for (const f of found) if (!base.some((b) => b.id === f.id)) base.push(toBaseline(f))
  return base.map((b) => {
    if (found.some((f) => f.id === b.id)) return b
    const seen = new Set<string>(), after: NonNullable<Baseline['after']> = []
    for (const x of b.before) {
      if (!x.type || !x.field) { after.push({ source: x.source, value: 'Finns' }); continue }
      const d = docs.find((q) => q.type === x.type), key = `${x.type}:${x.field}`
      if (seen.has(key)) continue
      seen.add(key); after.push({ source: d ? `${DOC[x.type].sv} v${d.version}` : DOC[x.type].sv, value: d?.fields[x.field] || 'Saknas' })
    }
    return { ...b, after }
  })
}

export const useStore = create<State>()((set, get) => {
  const lock = { classify: 0, review: 0, freight: 0 }
  const booking = new Set<string>()
  let quickBackup: Product | null = null
  /** Försändelser vars dokument ännu inte är låsta får sina originaldokument sparade innan produktdata ändras. */
  const freezeDocs = (affected: Shipment[]) => {
    const docs = { ...get().docs }
    for (const s of affected) if (!docs[s.id]) docs[s.id] = get().docsOf(s.id)
    set({ docs })
  }
  const codeChanged = (ids: string[], why: string) => {
    const hit = new Set(ids)
    const affected = get().shipments.filter((s) => isActive(s) && s.status !== 'Under transport' && s.status !== 'Utkast' && s.lines.some((l) => hit.has(l.productId)))
    if (!affected.length) return 0
    const keys = new Set(affected.map((s) => s.id))
    set({ shipments: get().shipments.map((s) => (keys.has(s.id) ? { ...s, recheck: why, status: s.status === 'Klar för intern granskning' || s.status === 'Godkänd internt' ? 'Pågående granskning' : s.status } : s)) })
    for (const s of affected.slice(0, 20)) get().log({ user: 'Automatisk kontroll', area: 'Försändelse', action: 'Ny kontroll krävs', object: s.id, link: `/forsandelser/${s.id}`, before: s.status, after: 'Produktdata ändrad' })
    return affected.length
  }
  const beforeChange = (ids: string[]) => { const hit = new Set(ids); freezeDocs(get().shipments.filter((s) => isActive(s) && s.lines.some((l) => hit.has(l.productId)))) }

  return {
    ...seed(), ready: false, toasts: [], classify: newClassify(), review: newReview(), registryScan: { phase: 'idle', progress: 0, total: 0, found: {}, scope: 'register' },
    demo: { open: false, scenario: null, step: 0, startedAt: 0, busy: false }, assistantOpen: false,

    toast: (text, kind = 'ok') => {
      // Under en presentation berättar presentationsfältet vad som händer. Bara stopp visas, så att inget skymmer innehållet.
      if (get().demo.scenario !== null && kind !== 'fel') return
      const id = uid('t'); set({ toasts: [...get().toasts.slice(-2), { id, text, kind }] }); setTimeout(() => get().dismiss(id), 4200)
    },
    dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    can: (p) => { const s = get(); const u = s.settings.users.find((x) => x.id === s.userId); return !!u && s.settings.roles[u.role].includes(p) },
    guard: (p) => { if (get().can(p)) return true; get().toast('Din roll saknar behörighet för åtgärden. Byt användare uppe till höger.', 'fel'); return false },
    userName: () => get().settings.users.find((u) => u.id === get().userId)?.name ?? 'Okänd',
    log: (e) => set({ audit: [{ id: uid('A'), at: nowIso(), user: get().userName(), ruleVersion: RULE_VERSION, ...e }, ...get().audit] }),
    notify: (n) => { if (get().settings.notifications[n.kind]) set({ notifications: [{ ...n, id: uid('N'), at: nowIso(), read: false }, ...get().notifications] }) },
    readNotifications: (id) => set({ notifications: get().notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) }),
    addComment: (ref, text) => set({ comments: [...get().comments, { id: uid('C'), ref, text, user: get().userName(), at: nowIso() }] }),
    addTask: (t) => {
      set({ tasks: [{ ...t, id: uid('T'), status: 'Öppen', createdAt: nowIso() }, ...get().tasks] })
      get().log({ area: 'Uppgift', action: 'Uppgift skapad', object: t.title, link: '/uppgifter', user: t.auto ? 'Automatisk regel' : undefined })
      if (t.assigneeId !== get().userId || t.auto) get().notify({ kind: 'Uppgifter', title: 'Ny uppgift tilldelad', body: `${t.title} (${get().settings.users.find((u) => u.id === t.assigneeId)?.name})`, to: '/uppgifter' })
    },
    updateTask: (id, patch) => {
      const old = get().tasks.find((t) => t.id === id)
      set({ tasks: get().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
      if (old && patch.status && patch.status !== old.status) get().log({ area: 'Uppgift', action: 'Uppgiftsstatus ändrad', object: old.title, link: '/uppgifter', before: old.status, after: patch.status })
    },

    product: (id) => { const i = id === undefined ? undefined : get().index.get(id); return i === undefined ? undefined : get().products[i] },
    shipment: (id) => get().shipments.find((s) => s.id === id),
    linesOf: (s) => s.lines.map((l) => get().product(l.productId)).filter((p): p is Product => !!p),
    docsOf: (id) => {
      const st = get()
      if (st.docs[id]) return st.docs[id]
      const s = st.shipment(id)
      return !s || id === DEMO_SHIPMENT || s.status === 'Utkast' ? [] : buildDocs(s, st.linesOf(s))
    },
    patchProducts: (ids, fn) => {
      const products = get().products.slice(), dirty = new Set(get().dirty)
      for (const id of ids) { const i = get().index.get(id); if (i !== undefined) { products[i] = fn(products[i]); dirty.add(id) } }
      set({ products, dirty, counts: countProducts(products) })
    },
    addProducts: (ps) => {
      const products = [...ps, ...get().products], dirty = new Set(get().dirty)
      ps.forEach((p) => dirty.add(p.id))
      set({ products, dirty, index: new Map(products.map((p, i) => [p.id, i])), counts: countProducts(products) })
    },
    editProduct: (id, patch) => {
      const st = get(), p = st.product(id)
      if (!p || !st.guard('klassificera')) return
      const changed = (Object.keys(patch) as (keyof Product)[]).filter((k) => patch[k] !== p[k])
      if (!changed.length) return
      const newCode = changed.includes('code')
      if (newCode || changed.includes('weight') || changed.includes('origin')) beforeChange([id])
      st.patchProducts([id], (x) => {
        const y = { ...x, ...patch, duty: newCode ? tariff(patch.code)?.duty ?? null : x.duty, erpSynced: false }
        if (newCode && y.code) return { ...y, status: 'Behöver granskas', reason: 'Koden är ändrad och väntar på godkännande', suggested: y.code }
        const c = checkProduct({ ...y, status: y.status === 'Väntar på komplettering' ? 'Verifierad' : y.status })
        return { ...y, ...c }
      })
      const LABEL: Partial<Record<keyof Product, string>> = { code: 'varukod', material: 'material', origin: 'ursprungsland', name: 'namn', weight: 'vikt', price: 'pris', usage: 'användning', supplierId: 'leverantör', category: 'kategori' }
      st.log({ area: 'Produkt', action: `Produkt ändrad: ${changed.map((k) => LABEL[k] ?? k).join(', ')}`, object: `${p.sku} ${p.name}`, link: `/produkter?produkt=${id}`, before: changed.map((k) => String(p[k] ?? 'saknas')).join(', '), after: changed.map((k) => String(patch[k] ?? 'saknas')).join(', '), decision: 'Ändrad av människa' })
      const n = newCode || changed.includes('weight') || changed.includes('origin') ? codeChanged([id], `${p.sku} har ändrats`) : 0
      st.toast(n ? `Sparat. ${n} ${n === 1 ? 'försändelse behöver' : 'försändelser behöver'} kontrolleras på nytt.` : 'Ändringarna är sparade.')
    },
    suggestProducts: (ids) => {
      let n = 0
      get().patchProducts(ids, (p) => { const s = suggestFor(p); if (!s) return p; n++; return { ...p, suggested: s, status: p.status === 'Saknar varukod' ? 'Behöver granskas' : p.status, reason: p.status === 'Saknar varukod' ? 'AI-förslag väntar på granskning' : p.reason } })
      get().log({ area: 'Klassificering', action: 'Massklassificering', object: `${num(ids.length)} produkter`, link: '/produkter', after: `${num(n)} förslag`, ai: 'Förslag skapade av lokal regelmodell' })
      set({ live: { ...get().live, classifications: get().live.classifications + n } })
      return n
    },
    approveProducts: (ids, codeOverride) => {
      const st = get()
      if (!st.guard('godkänna')) return 0
      const ok = ids.map((id) => st.product(id)).filter((p): p is Product => !!p && !!(codeOverride ?? p.suggested ?? p.code) && !!p.material && !!p.origin)
      const changing = ok.filter((p) => (codeOverride ?? p.suggested ?? p.code) !== p.code)
      beforeChange(changing.map((p) => p.id))
      st.patchProducts(ok.map((p) => p.id), (p) => { const c = codeOverride ?? p.suggested ?? p.code!; return { ...p, code: c, suggested: null, duty: tariff(c)?.duty ?? null, status: 'Verifierad', reason: 'Godkänd internt av behörig användare', lastChecked: DEMO_TODAY, erpSynced: p.erpSynced && c === p.code, regulationId: undefined } })
      for (const p of ok.slice(0, 25)) { const c = codeOverride ?? p.suggested ?? p.code!; st.log({ area: 'Klassificering', action: 'Klassificering godkänd internt', object: `${p.sku} ${p.name}`, link: `/produkter?produkt=${p.id}`, before: fmt(p.code), after: fmt(c), ai: p.suggested ? fmt(p.suggested) : undefined, decision: 'Godkänd av människa' }) }
      if (ok.length > 25) st.log({ area: 'Klassificering', action: 'Massgodkännande', object: `${num(ok.length)} produkter`, link: '/produkter', decision: 'Godkänd av människa' })
      codeChanged(changing.map((p) => p.id), 'Varukoden har ändrats')
      return ok.length
    },
    syncProducts: (ids) => {
      const st = get()
      if (!st.guard('integrationer')) return false
      if (!st.settings.rules.erpSync) { st.toast('Synkronisering till ERP är avstängd under Inställningar, Automatisering.', 'fel'); return false }
      const ok = ids.map((i) => st.product(i)).filter((p): p is Product => !!p && p.status === 'Verifierad')
      if (!ok.length) { st.toast('Bara godkända varukoder kan synkroniseras.', 'fel'); return false }
      // Det som redan finns i affärssystemet skickas inte en gång till.
      const ps = ok.filter((p) => !p.erpSynced)
      if (!ps.length) { st.toast(`${ok.length === 1 ? 'Varukoden finns' : 'Varukoderna finns'} redan i Dynamics 365. Ingen ny registrering görs.`, 'info'); return false }
      void dynamics.pushCodes(ps.map((p) => ({ sku: p.sku, code: p.code! })))
      st.patchProducts(ps.map((p) => p.id), (p) => ({ ...p, erpSynced: true }))
      const erp = st.integrations.find((x) => x.id === 'd365')!
      st.setIntegration('d365', { state: 'Simulerat ansluten', history: [{ at: nowIso(), text: 'Godkända varukoder skickade till ERP', count: ps.length, ok: true }, ...erp.history] })
      st.log({ area: 'Integration', action: 'Varukoder synkroniserade till ERP (simulerat)', object: ps.length === 1 ? `${ps[0].sku} ${ps[0].name}` : `${ps.length} produkter`, link: '/integrationer', after: 'Microsoft Dynamics 365' })
      st.toast(`${ps.length === 1 ? 'Varukoden är synkroniserad' : `${ps.length} varukoder är synkroniserade`} med Dynamics 365 (simulerat).`)
      return true
    },
    scan: async (scope = 'register') => {
      if (get().registryScan.phase === 'running') return
      const pool = scope === 'erp' ? get().products.filter((p) => p.source === 'Dynamics 365') : get().products
      const found: Scan['found'] = {}, changes = new Map<string, ReturnType<typeof checkProduct>>()
      set({ registryScan: { phase: 'running', progress: 0, total: pool.length, found: {}, scope } })
      const chunk = Math.ceil(pool.length / 40)
      for (let i = 0; i < pool.length; i += chunk) {
        for (const p of pool.slice(i, i + chunk)) {
          const r = checkProduct(p, scope === 'register')
          if (r.status !== 'Verifierad') found[r.status] = (found[r.status] ?? 0) + 1
          if (r.status !== p.status || r.suggested !== p.suggested) changes.set(p.id, r)
        }
        set({ registryScan: { phase: 'running', progress: Math.min(pool.length, i + chunk), total: pool.length, found: { ...found }, scope } })
        await wait(scope === 'erp' ? 55 : 75)
      }
      if (changes.size) get().patchProducts([...changes.keys()], (p) => ({ ...p, ...changes.get(p.id)! }))
      const total = Object.values(found).reduce((a, b) => a + (b ?? 0), 0)
      set({ registryScan: { phase: 'done', progress: pool.length, total: pool.length, found, scope } })
      get().log({ user: 'Automatisk kontroll', area: 'Produkt', action: scope === 'erp' ? 'Importerade produkter analyserade' : 'Hela produktregistret analyserat', object: `${num(pool.length)} produkter`, link: '/produkter', after: `${num(total)} avvikelser` })
      const lacking = (found['Väntar på komplettering'] ?? 0)
      if (get().settings.rules.missingInfoTask && lacking && !get().tasks.some((t) => t.auto && t.status !== 'Löst' && t.title.includes(scope === 'erp' ? 'importerade' : 'i registret')))
        get().addTask({ title: `Komplettera uppgifter för ${lacking} ${scope === 'erp' ? 'importerade produkter' : 'produkter i registret'}`, description: 'Material eller ursprungsland saknas. Skapad automatiskt.', assigneeId: 'U5', priority: 'Normal', due: '2027-01-05', auto: true })
    },
    closeScan: () => set({ registryScan: { ...get().registryScan, phase: 'idle' } }),
    importErp: async () => {
      const rows = await dynamics.fetchProducts()
      const fresh = rows.filter((r) => !get().index.has(r.id))
      // Importen läggs in som ogranskad. Regelkontrollen avgör därefter status.
      if (fresh.length) get().addProducts(fresh.map((p) => ({ ...p, status: 'Behöver granskas', reason: 'Importerad, ännu inte kontrollerad', suggested: null })))
      const erp = get().integrations.find((x) => x.id === 'd365')!
      get().setIntegration('d365', { state: 'Simulerat ansluten', history: [{ at: nowIso(), text: fresh.length ? 'Import av produkter' : 'Synkronisering utan nya produkter', count: fresh.length, ok: true }, ...erp.history] })
      get().log({ area: 'Integration', action: 'Produkter importerade (simulerat)', object: 'Microsoft Dynamics 365', link: '/integrationer', after: `${fresh.length} nya produkter` })
      get().notify({ kind: 'Integrationer', title: `${fresh.length} produkter importerade`, body: 'Från Microsoft Dynamics 365 (simulerat).', to: '/produkter?kalla=Dynamics 365' })
      return fresh
    },

    patchShipment: (id, patch) => set({ shipments: get().shipments.map((s) => (s.id === id ? { ...s, ...patch } : s)) }),
    createShipment: (s) => {
      const n = Math.max(...get().shipments.map((x) => Number(x.id.slice(-4)))) + 1
      const id = `CP-2026-${String(n).padStart(4, '0')}`
      set({ shipments: [...get().shipments, { ...s, id, status: 'Väntar på dokument', findings: [], reviewed: false, runs: [], inject: [] }], docs: { ...get().docs, [id]: [] } })
      get().log({ area: 'Försändelse', action: 'Försändelse skapad', object: id, link: `/forsandelser/${id}`, after: 'Väntar på dokument' })
      get().toast(`${id} är skapad.`)
      return id
    },
    approveShipment: (id) => {
      const st = get(), s = st.shipment(id)
      if (!s || !st.guard('godkänna')) return false
      const crit = openFindings(s).filter((f) => f.severity === 'Kritiskt fel').length
      if (crit && st.settings.rules.criticalBlocks) { st.toast(`${crit} ${crit === 1 ? 'kritiskt fel' : 'kritiska fel'} måste åtgärdas innan försändelsen kan godkännas internt.`, 'fel'); return false }
      if (!s.reviewed) { st.toast('Försändelsen måste granskas innan den kan godkännas internt.', 'fel'); return false }
      if (s.recheck) { st.toast('Produktdata har ändrats. Kör en ny kontroll först.', 'fel'); return false }
      st.patchShipment(id, { status: 'Godkänd internt' })
      st.log({ area: 'Försändelse', action: 'Försändelse godkänd internt', object: id, link: `/forsandelser/${id}`, before: s.status, after: 'Godkänd internt', decision: 'Godkänd av människa' })
      st.toast(`${id} är godkänd internt. Det är inte ett myndighetsbeslut.`)
      return true
    },
    advanceShipment: (id, to) => {
      const s = get().shipment(id)
      if (!s || !get().guard('försändelser')) return
      get().patchShipment(id, { status: to })
      get().log({ area: 'Försändelse', action: 'Status ändrad', object: id, link: `/forsandelser/${id}`, before: s.status, after: to })
      get().toast(`${id}: ${to}.`)
    },

    setReview: (p) => set({ review: { ...get().review, ...p } }),
    openReview: (id) => {
      lock.review++
      const s = get().shipment(id)
      set({ review: { ...newReview(id), phase: s?.reviewed ? 'done' : 'idle' } })
      if (s?.reviewed) {
        const ps = get().linesOf(s)
        void reviewer.review({ docs: activeDocs(get().docsOf(id)), products: ps, required: requiredDocs(s), expectedNet: weightOf(s, ps), expected: s.lines.map((l, i) => ({ sku: ps[i]?.sku ?? '', qty: l.qty })).filter((x) => x.sku) }).then((r) => { if (get().review.shipmentId === id) get().setReview({ checks: r.checks }) })
      }
    },
    addDocs: (id, docs) => { set({ docs: { ...get().docs, [id]: [...get().docsOf(id), ...docs] } }); get().setReview({ phase: 'idle', selected: null }) },
    updateDocFields: (sid, docId, fields, type, lines, open = [], derived = [], extra) => set({ docs: { ...get().docs, [sid]: get().docsOf(sid).map((d) => (d.id === docId ? { ...patchDoc(d, fields), fields, type: type ?? d.type, ...(lines ? { lines: lines.length ? lines : undefined, reading: { ...d.reading, issues: open, confirmed: !open.length, derived: derived.length ? derived : undefined, ...(extra === undefined ? {} : { extra: extra || undefined }) } } : {}) } : d)) } }),
    removeDoc: (sid, docId) => { set({ docs: { ...get().docs, [sid]: get().docsOf(sid).filter((d) => d.id !== docId) }, baselines: without(get().baselines, sid) }); get().setReview({ phase: 'idle', selected: null, checks: [] }) },
    loadDemoDocs: () => {
      lock.review++
      const s = demoShipment(get().product('P00001')!)
      const ps = get().linesOf(s)
      lock.freight++
      set({ baselines: without(get().baselines, DEMO_SHIPMENT), bookings: without(get().bookings, DEMO_SHIPMENT), docs: { ...get().docs, [DEMO_SHIPMENT]: buildDocs(s, ps) }, shipments: get().shipments.map((x) => (x.id === DEMO_SHIPMENT ? { ...s, status: 'Pågående granskning' } : x)), review: newReview() })
      get().log({ area: 'Dokument', action: 'Dokument uppladdade', object: DEMO_SHIPMENT, link: `/forsandelser/${DEMO_SHIPMENT}`, after: '4 dokument', docs: ['Handelsfaktura', 'Packlista', 'Konossement', 'Produktblad'] })
    },
    loadCorrected: () => {
      const id = get().review.shipmentId, s = get().shipment(id)
      if (!s) return
      const docs = get().docsOf(id)
      const fixed = correctedVersion(docs, openFindings(s), nowIso(), party(s.supplierId).name)
      if (!fixed.length) return get().toast('Det finns inget att korrigera.', 'info')
      set({ docs: { ...get().docs, [id]: [...docs, ...fixed] }, review: { ...get().review, phase: 'idle', selected: null, checks: [], previous: openFindings(s).length } })
      get().log({ area: 'Dokument', action: 'Korrigerad version mottagen', object: id, link: `/forsandelser/${id}`, before: 'Version 1', after: fixed.map((d) => `${DOC[d.type].sv} v${d.version}`).join(', '), docs: fixed.map((d) => DOC[d.type].sv) })
      get().toast(`${fixed.length} korrigerade dokument är inlästa. Originalen är oförändrade.`)
    },
    findingsOf: (id) => (id === CUSTOM ? get().customFindings : get().shipment(id)?.findings ?? []),
    runReview: async (fast) => {
      const st = get(), id = st.review.shipmentId, run = ++lock.review
      const docs = activeDocs(st.docsOf(id))
      if (!docs.length) return st.toast('Ladda upp minst ett dokument först.', 'fel')
      const s = st.shipment(id)
      /* Egna dokument räknas som granskade när de har ett tidigare resultat, så att en ny körning inte räknas som en ny försändelse. */
      const before = st.review.previous ?? (s ? (s.reviewed ? openFindings(s).length : null) : st.baselines[id] ? st.customFindings.length : null)
      set({ review: { ...st.review, phase: 'running', step: 0, selected: null, previous: before } })
      for (let i = 0; i < REVIEW_STEPS.length; i++) { set({ review: { ...get().review, step: i } }); await wait(fast ? 90 : 520); if (run !== lock.review) return }
      let products: Product[]
      if (s) products = st.linesOf(s)
      else {
        const skus = new Set(docs.flatMap((d) => (d.fields.article ?? '').split(',').map((x) => x.trim().toUpperCase())).filter(Boolean))
        products = skus.size ? st.products.filter((p) => skus.has(p.sku.toUpperCase())) : []
      }
      const q = products.length === 1 && new Set(docs.flatMap((d) => d.lines?.map((l) => l.article.toUpperCase()) ?? [])).size < 2 ? parseNumber(docs.find((d) => d.fields.quantity)?.fields.quantity) ?? 0 : 0
      const res = await reviewer.review({ docs, products, required: s ? requiredDocs(s) : [], expectedNet: s ? weightOf(s, products) : q ? q * products[0].weight : undefined, expected: s ? s.lines.map((l, i) => ({ sku: products[i]?.sku ?? '', qty: l.qty })).filter((x) => x.sku) : undefined })
      if (run !== lock.review) return
      const passed = res.checks.filter((c) => c.status === 'Godkänd').length
      const crit = res.findings.filter((f) => f.severity === 'Kritiskt fel').length
      const fresh = Math.max(0, res.findings.length - (before ?? 0))
      set({ live: { ...get().live, docs: get().live.docs + docs.length, errors: get().live.errors + fresh, shipments: get().live.shipments + (before === null ? 1 : 0) }, review: { ...get().review, phase: 'done', checks: res.checks, selected: null, run: run } })
      set({ baselines: { ...get().baselines, [id]: trackBaseline(get().baselines[id] ?? (s ? s.findings : get().customFindings).map(toBaseline), res.findings, docs) } })
      if (!s) { set({ customFindings: res.findings }); get().log({ area: 'Dokument', action: 'Dokumentkontroll genomförd', object: 'Egna dokument', link: '/dokument', after: `${res.findings.length} avvikelser`, docs: docs.map((d) => DOC[d.type].sv) }); return }
      const locked = s.status === 'Under transport' || s.status === 'Levererad' || (s.status === 'Godkänd internt' && !res.findings.length)
      const next: Shipment = { ...s, findings: res.findings, reviewed: true, recheck: undefined, runs: [...s.runs, { at: nowIso(), user: get().userName(), checks: res.checks.length, passed, findings: res.findings.length, label: s.runs.length ? `Kontroll ${s.runs.length + 1}` : 'Första kontroll' }] }
      next.status = locked ? s.status : statusFromFindings(next)
      st.patchShipment(id, next)
      get().log({ user: 'Automatisk kontroll', area: 'Dokument', action: 'Dokumentkontroll genomförd', object: id, link: `/forsandelser/${id}`, before: before === null ? s.status : `${before} avvikelser`, after: `${res.findings.length} avvikelser, ${next.status.toLowerCase()}`, docs: docs.map((d) => `${DOC[d.type].sv} v${d.version}`) })
      if (crit) get().notify({ kind: 'Dokument', title: `Kritiska fel i ${id}`, body: `${res.findings.length} avvikelser varav ${crit} kritiska.`, to: `/dokument?forsandelse=${id}` })
      else if (!res.findings.length && before) get().notify({ kind: 'Dokument', title: `${id} är klar för intern granskning`, body: `Alla ${before} avvikelser är hanterade.`, to: `/forsandelser/${id}` })
    },
    setFinding: (sid, fid, patch) => {
      const map = (fs: Finding[]) => fs.map((f) => (f.id === fid ? { ...f, ...patch } : f))
      if (sid === CUSTOM) return set({ customFindings: map(get().customFindings) })
      const s = get().shipment(sid)
      if (!s) return
      const old = s.findings.find((f) => f.id === fid)
      const next = { ...s, findings: map(s.findings) }
      if (!['Under transport', 'Levererad'].includes(s.status)) next.status = statusFromFindings(next)
      get().patchShipment(sid, next)
      if (old && patch.state && patch.state !== old.state) get().log({ area: 'Dokument', action: patch.state === 'Åtgärdad' ? 'Avvikelse markerad som åtgärdad' : patch.state, object: `${sid}: ${old.title}`, link: `/dokument?forsandelse=${sid}`, before: old.state, after: patch.state, decision: patch.state === 'Åtgärdad' ? 'Markerad av människa' : undefined })
    },
    createDraft: (sid, finding, values) => {
      if (!get().guard('dokument')) return
      const docs = get().docsOf(sid), act = activeDocs(docs), drafts: DocRecord[] = []
      for (const type of new Set(values.map((v) => v.type))) {
        const base = docs.filter((d) => d.type === type && d.state === 'Utkast').at(-1) ?? act.find((d) => d.type === type)
        if (!base) continue
        const version = Math.max(...docs.filter((d) => d.type === type).map((d) => d.version)) + 1
        drafts.push({ ...patchDoc(base, Object.fromEntries(values.filter((v) => v.type === type).map((v) => [v.field, v.value]))), id: `${sid}-${type}-v${version}`, version, state: 'Utkast', createdAt: nowIso(), createdBy: get().userName(), note: `Rättning: ${finding.title}`, fileKey: undefined, boxes: undefined })
      }
      set({ docs: { ...get().docs, [sid]: [...docs, ...drafts] } })
      get().setFinding(sid, finding.id, { state: 'Utkast skapat' })
      get().log({ area: 'Dokument', action: 'Rättelseutkast skapat', object: `${sid}: ${finding.title}`, link: `/dokument?forsandelse=${sid}`, before: finding.refs.filter((r) => r.deviates).map((r) => r.value).join(', '), after: values.map((v) => `${FIELD[v.field].sv}: ${v.value}`).join(', '), docs: drafts.map((d) => `${DOC[d.type].sv} v${d.version}`) })
      get().toast('Utkastet är sparat som en ny version. Originalet är oförändrat.')
    },
    createDocs: async (sid, facts, types) => {
      if (!types.length || !get().guard('dokument') || !get().guard('godkänna')) return
      // Dokument som redan skapats här följer alltid med, annars skulle de kunna skilja sig från de nya.
      const docs = get().docsOf(sid), can = creatable(get().shipment(sid), docs), all = [...new Set([...createdDocs(docs).map((d) => d.type), ...types.filter((t) => can.includes(t))])]
      if (!all.length) return
      const next = docsFromFacts(sid, facts, all, docs, nowIso(), get().userName()), again = docs.some((d) => d.source === 'Skapad')
      set({ docs: { ...get().docs, [sid]: [...docs, ...next] } })
      get().log({ area: 'Dokument', action: again ? 'Dokument uppdaterade ur samma uppgifter' : 'Dokument skapade ur samma uppgifter', object: sid === CUSTOM ? 'Egna dokument' : sid, link: `/dokument?forsandelse=${sid}`, after: `${next.length} dokument`, docs: next.map((d) => `${docTitle(d).sv} v${d.version}`), decision: 'Godkänd av människa' })
      get().toast(again ? `Ny version av ${next.length} dokument med samma uppgifter.` : `${next.length} dokument är skapade ur samma uppgifter.`)
      await get().runReview(true)
    },
    unifyField: async (sid, finding, values) => {
      if (!values.length || !get().guard('dokument') || !get().guard('godkänna')) return
      const docs = get().docsOf(sid), act = activeDocs(docs), next: DocRecord[] = []
      for (const type of new Set(values.map((v) => v.type))) {
        const base = act.find((d) => d.type === type)
        if (!base) continue
        const version = Math.max(...docs.filter((d) => d.type === type).map((d) => d.version)) + 1
        next.push({ ...patchDoc(base, Object.fromEntries(values.filter((v) => v.type === type).map((v) => [v.field, v.value]))), id: `${sid}-${type}-v${version}`, version, state: 'Godkänt utkast', createdAt: nowIso(), createdBy: get().userName(), note: `Genomgående rättning: ${finding.title}`, fileKey: undefined, boxes: undefined })
      }
      if (!next.length) return
      set({ docs: { ...get().docs, [sid]: [...docs, ...next] } })
      get().log({ area: 'Dokument', action: 'Genomgående rättning införd', object: `${sid}: ${finding.title}`, link: `/dokument?forsandelse=${sid}`, before: [...new Set(finding.refs.map((r) => r.value))].join(', '), after: `${FIELD[values[0].field].sv}: ${values[0].value}`, docs: next.map((d) => `${DOC[d.type].sv} v${d.version}`), decision: 'Godkänd av människa' })
      get().toast(`Värdet är infört i ${next.length} dokument som nya versioner. Originalen är oförändrade.`)
      await get().runReview(true)
    },
    approveDraft: (sid, docId) => {
      if (!get().guard('godkänna')) return
      const d = get().docsOf(sid).find((x) => x.id === docId)
      if (!d) return
      set({ docs: { ...get().docs, [sid]: get().docsOf(sid).map((x) => (x.id === docId || (x.type === d.type && x.state === 'Utkast' && x.version < d.version) ? { ...x, state: 'Godkänt utkast' as const } : x)) } })
      get().log({ area: 'Dokument', action: 'Rättelseutkast godkänt', object: `${sid}: ${DOC[d.type].sv} v${d.version}`, link: `/dokument?forsandelse=${sid}`, before: 'Utkast', after: 'Godkänt utkast', decision: 'Godkänd av människa' })
      get().toast('Utkastet är godkänt. Kör en ny granskning för att uppdatera resultatet.')
    },
    bookFreight: async (sid, form) => {
      const st = get(), s = st.shipment(sid)
      if (!s || !st.guard('försändelser') || booking.has(sid) || activeBooking(st.bookings[sid])) return false
      const docs = st.docsOf(sid), carriers = freight.carriers(s.mode), carrier = carriers.find((c) => c.id === form.carrierId)
      if (!carrier || bookingBlockers(s, docs, st.linesOf(s)).length || Object.keys(formErrors(form, s, carriers.map((c) => c.id))).length) { st.toast('Frakten kan inte bokas ännu. Kontrollera uppgifterna.', 'fel'); return false }
      const request = bookingRequest(s, docs, form), run = lock.freight, by = st.userName()
      booking.add(sid)
      try {
        const { ref } = await freight.book(request, `${sid.slice(-4)}-${(st.bookings[sid]?.length ?? 0) + 1}`)
        if (run !== lock.freight) return false
        set({ bookings: { ...get().bookings, [sid]: [...(get().bookings[sid] ?? []), { ref, carrier: carrier.name, status: 'Bokad', simulated: freight.simulated, request, at: nowIso(), by }] } })
        get().log({ user: by, area: 'Försändelse', action: `Frakt bokad${freight.simulated ? ' (simulerat)' : ''}`, object: sid, link: `/forsandelser/${sid}?flik=frakt`, after: `${carrier.name}, ${ref}`, decision: 'Godkänd av människa' })
        get().toast(`Frakten är bokad${freight.simulated ? ' (simulerat). Inget har skickats till transportören' : ''}.`)
        return true
      } catch { get().toast('Bokningen gick inte igenom. Försök igen.', 'fel'); return false } finally { booking.delete(sid) }
    },
    cancelFreight: async (sid) => {
      const st = get(), b = activeBooking(st.bookings[sid]), s = st.shipment(sid)
      if (!b || !s || !st.guard('försändelser')) return
      if (s.status === 'Under transport' || s.status === 'Levererad') return st.toast('Transporten har avgått och kan inte avbokas här.', 'fel')
      const run = lock.freight
      try { await freight.cancel(b.ref) } catch { return get().toast('Avbokningen gick inte igenom. Försök igen.', 'fel') }
      if (run !== lock.freight) return
      set({ bookings: { ...get().bookings, [sid]: (get().bookings[sid] ?? []).map((x) => (x.ref === b.ref ? { ...x, status: 'Avbokad' as const, cancelledAt: nowIso(), cancelledBy: get().userName() } : x)) } })
      get().log({ area: 'Försändelse', action: `Frakt avbokad${b.simulated ? ' (simulerat)' : ''}`, object: sid, link: `/forsandelser/${sid}?flik=frakt`, before: `${b.carrier}, ${b.ref}`, after: 'Avbokad' })
      get().toast('Frakten är avbokad.')
    },
    requestCompletion: (sid, f) => {
      if (!get().guard('dokument')) return
      const s = get().shipment(sid)
      get().addTask({ title: `Följ upp komplettering: ${f.title.toLowerCase()}`, description: `${f.recommendation}${s ? ` Mottagare: ${party(s.supplierId).name}.` : ''}`, assigneeId: s?.ownerId ?? get().userId, priority: f.severity === 'Kritiskt fel' ? 'Hög' : 'Normal', due: '2026-12-29', ref: s ? { kind: 'shipment', id: sid } : undefined })
      get().setFinding(sid, f.id, { state: 'Komplettering begärd' })
      get().toast('Begäran är registrerad och en uppgift är skapad. Inget meddelande skickas från demon.')
    },

    publishRegulation: () => {
      const reg = get().regs.find((r) => r.id === SCENARIO_REG)!
      if (reg.live) return
      set({ regs: get().regs.map((r) => (r.id === SCENARIO_REG ? { ...r, live: true } : r)) })
      get().log({ user: 'Automatisk kontroll', area: 'Regelbevakning', action: 'Ny regeländring mottagen (simulerad)', object: `${reg.id} ${reg.title}`, link: `/regelbevakning/${reg.id}` })
      const n = get().settings.rules.regAutoCheck ? get().flagRegulation(reg.id) : get().products.filter((p) => affects(reg, p)).length
      if (get().settings.subscriptions.includes(reg.category)) get().notify({ kind: 'Regeländringar', title: `Regeländring berör ${n} produkter`, body: `${reg.title} (simulerat exempel).`, to: `/regelbevakning/${reg.id}` })
    },
    flagRegulation: (id) => {
      const reg = get().regs.find((r) => r.id === id)!
      const hit = get().products.filter((p) => affects(reg, p) && p.regulationId !== id && p.code !== reg.remap?.to)
      if (reg.remap && hit.length) get().patchProducts(hit.map((p) => p.id), (p) => ({ ...p, status: 'Inaktuell varukod', suggested: reg.remap!.to, regulationId: id, reason: `Berörs av ${id}: ${reg.title}` }))
      if (hit.length) { codeChanged(hit.map((p) => p.id), `Berörs av ${id}`); get().log({ user: 'Automatisk kontroll', area: 'Regelbevakning', action: 'Produkter flaggade', object: id, link: `/regelbevakning/${id}`, after: `${hit.length} produkter` }) }
      return hit.length
    },
    approveRegulation: (id, ids) => {
      const n = get().approveProducts(ids)
      if (!n) return
      const reg = get().regs.find((r) => r.id === id)!
      const left = get().products.filter((p) => p.regulationId === id).length + (id === 'REG-118' ? get().counts.byStatus['Inaktuell varukod'] : 0)
      set({ regs: get().regs.map((r) => (r.id === id ? { ...r, status: left ? 'Pågår' : 'Hanterad' } : r)) })
      get().log({ area: 'Regelbevakning', action: 'Omklassificering godkänd internt', object: `${id} ${reg.title}`, link: `/regelbevakning/${id}`, before: fmt(reg.remap?.from), after: fmt(reg.remap?.to), decision: `${n} produkter godkända av människa` })
      get().toast(`${n} produkter är uppdaterade och godkända internt.`)
    },
    assignRegulation: (id, userId) => {
      const reg = get().regs.find((r) => r.id === id)!
      set({ regs: get().regs.map((r) => (r.id === id ? { ...r, assigneeId: userId, status: r.status === 'Ny' ? 'Pågår' : r.status } : r)) })
      get().addTask({ title: `Hantera regeländring ${id}`, description: reg.action, assigneeId: userId, priority: 'Hög', due: reg.effective > DEMO_TODAY ? reg.effective : '2026-12-29', ref: { kind: 'regulation', id } })
      get().toast(`Uppgiften är tilldelad ${get().settings.users.find((u) => u.id === userId)?.name}.`)
    },
    setIntegration: (id, patch) => set({ integrations: get().integrations.map((i) => (i.id === id ? { ...i, ...patch } : i)) }),
    updateSettings: (fn, what, before, after) => {
      if (!get().guard('inställningar')) return
      const settings = fn(structuredClone(get().settings))
      setDisplayCurrency(settings.currency)
      set({ settings })
      get().log({ area: 'Inställning', action: 'Inställning ändrad', object: what, link: '/installningar', before, after })
    },
    setRoi: (p) => set({ roi: { ...get().roi, ...p } }),
    setUser: (id) => { set({ userId: id }); const u = get().settings.users.find((x) => x.id === id)!; get().toast(`Du arbetar nu som ${u.name}, ${u.role.toLowerCase()}.`, 'info') },
    setUnit: (unit) => set({ unit }),

    setClassify: (p) => set({ classify: { ...get().classify, ...p } }),
    resetClassify: (m) => { lock.classify++; set({ classify: newClassify(m ?? get().classify.method) }) },
    chooseProfile: (id, extra = {}) => {
      lock.classify++
      const p = profileFor(id), c = get().classify
      const ctx = { ...c.ctx, category: p.category, material: extra.ctx?.material || c.ctx.material || p.material, usage: c.ctx.usage || p.usage, ...extra.ctx }
      const text = `${extra.sourceText ?? c.sourceText} ${ctx.material !== p.material ? ctx.material : ''}`
      const answers = detectAnswers(p, text)
      set({ classify: { ...c, profileId: id, name: p.name, ...extra, ctx, answers, detected: Object.keys(answers), result: null, override: undefined, done: {}, assumed: [], erp: undefined, phase: 'questions' } })
    },
    classifyProduct: (p) => {
      lock.classify++
      const id = profileForFamily(p.family)
      set({ classify: { ...newClassify('erp'), productId: p.id } })
      get().chooseProfile(id, { method: 'erp', productId: p.id, name: p.name, image: undefined, sourceName: p.sku, sourceText: `${FAMILY.get(p.family)?.name ?? ''} ${p.name} ${p.material ?? ''}`, ctx: { direction: 'Import', origin: p.origin ?? 'CN', from: p.origin ?? 'CN', to: 'SE', category: p.category, material: p.material ?? '', usage: p.usage } })
    },
    runClassify: async (answers) => {
      const run = ++lock.classify, c = get().classify, p = profileFor(c.profileId!)
      const a = { ...c.answers, ...answers }
      set({ classify: { ...c, answers: a, assumed: [...c.assumed.filter((k) => !(answers && k in answers)), ...Object.keys(answers ?? {}).filter((k) => !c.answers[k])], phase: 'analysing', step: 0, result: null, done: {}, override: undefined, erp: undefined } })
      for (let i = 0; i < CLASSIFY_STEPS.length; i++) { set({ classify: { ...get().classify, step: i } }); await wait(620); if (run !== lock.classify) return }
      const result = await classifier.classify(p, a, c.ctx, get().settings.ai.threshold)
      if (run !== lock.classify) return
      set({ classify: { ...get().classify, phase: 'result', result, run: c.run + 1 }, live: { ...get().live, classifications: get().live.classifications + 1 } })
      get().log({ user: 'AI-analys (demo)', area: 'Klassificering', action: 'Klassificeringsförslag skapat', object: c.name, link: '/klassificering', ai: result.code ? `${fmt(result.code)} (${result.confidence} %)` : 'Ingen kod kunde föreslås', after: result.needsHuman ? 'Kräver mänsklig bedömning' : 'Väntar på godkännande' })
    },
    saveClassification: (silent) => {
      const c = get().classify
      if (!c.result || !get().guard('klassificera')) return null
      const p = profileFor(c.profileId!), fullCode = c.override?.code ?? c.result.taric ?? c.result.code
      const existing = c.productId ?? get().products.find((x) => x.sku === p.sku && x.source === 'AI-klassificering')?.id
      if (existing) { if (!c.productId) get().setClassify({ productId: existing }); if (!silent) { get().patchProducts([existing], (x) => (x.status === 'Verifierad' ? x : { ...x, suggested: fullCode, material: x.material ?? c.ctx.material, origin: c.ctx.origin, status: fullCode ? 'Behöver granskas' : 'Saknar varukod', reason: 'AI-förslag väntar på granskning' })); get().toast('Förslaget är sparat på produkten.') } get().setClassify({ done: { ...get().classify.done, saved: true } }); return existing }
      const demo = c.name === p.name && !p.id.startsWith('fam:')
      const id = uid('X')
      get().addProducts([{ id, sku: demo ? p.sku : `NY-${10000 + get().products.filter((x) => x.id.startsWith('X')).length + 1}`, name: c.name, category: c.ctx.category || p.category, family: p.family, origin: c.ctx.origin, supplierId: p.supplierId, material: c.ctx.material || p.material, usage: c.ctx.usage || p.usage, code: null, suggested: fullCode, duty: null, lastChecked: DEMO_TODAY, status: fullCode ? 'Behöver granskas' : 'Saknar varukod', reason: 'AI-förslag väntar på granskning', weight: p.weight, price: p.price, image: c.image?.startsWith('blob:') || c.image?.startsWith('data:') ? undefined : c.image, erpSynced: false, source: 'AI-klassificering' }])
      get().setClassify({ productId: id, done: { ...get().classify.done, saved: true } })
      get().log({ area: 'Produkt', action: 'Produkt sparad i registret', object: c.name, link: `/produkter?produkt=${id}`, after: fmt(fullCode), ai: fmt(c.result.code) })
      if (!silent) get().toast('Produkten är sparad i registret och väntar på godkännande.')
      return id
    },
    approveClassification: () => {
      const c = get().classify
      if (!c.result || c.done.approved || !get().guard('godkänna')) return
      const fullCode = c.override?.code ?? c.result.taric ?? c.result.code
      if (!fullCode) return get().toast('Välj en varukod manuellt eller skicka till specialist.', 'fel')
      const id = get().saveClassification(true)
      if (!id) return
      const was = get().product(id)!
      const before: ErpRecord = { sku: was.sku, name: was.name, code: was.code, duty: was.code ? was.duty : null, material: was.material, origin: was.origin, checked: was.status === 'Verifierad' ? was.lastChecked : null }
      get().patchProducts([id], (p) => ({ ...p, material: p.material ?? c.ctx.material, origin: p.origin ?? c.ctx.origin, suggested: fullCode }))
      if (!get().approveProducts([id], fullCode)) return
      const now = get().product(id)!
      get().setClassify({ done: { ...get().classify.done, approved: true, saved: true, synced: now.erpSynced }, erp: { before, phase: now.erpSynced ? 'current' : 'review', step: 0 } })
      get().toast('Klassificeringen är godkänd internt och registret är uppdaterat.')
    },
    syncClassification: async () => {
      const st = get(), c = st.classify, p = st.product(c.productId)
      if (!p || !c.done.approved || c.erp?.phase === 'running') return
      const before: ErpRecord = c.erp?.before ?? { sku: p.sku, name: p.name, code: p.code, duty: p.duty, material: p.material, origin: p.origin, checked: p.lastChecked }
      if (p.erpSynced) { st.setClassify({ done: { ...c.done, synced: true }, erp: { before, phase: c.erp?.phase === 'done' ? 'done' : 'current', step: 0 } }); st.toast('Varukoden finns redan i Dynamics 365. Ingen ny registrering görs.', 'info'); return }
      if (!st.guard('integrationer')) return
      if (!st.settings.rules.erpSync) return st.toast('Synkronisering till ERP är avstängd under Inställningar, Automatisering.', 'fel')
      const run = lock.classify
      for (let i = 0; i < ERP_SYNC_STEPS.length - 1; i++) {
        st.setClassify({ erp: { before, phase: 'running', step: i } })
        await wait(430)
        if (run !== lock.classify) return
        // Själva uppdateringen görs en gång, i steget som uppdaterar varukoden.
        if (i === 2 && !get().syncProducts([p.id])) return get().setClassify({ erp: { before, phase: 'review', step: 0 } })
      }
      get().setClassify({ done: { ...get().classify.done, synced: true }, erp: { before, phase: 'done', step: ERP_SYNC_STEPS.length - 1 } })
    },
    sendToSpecialist: () => {
      const c = get().classify, id = get().saveClassification(true)
      if (!id) return
      get().addTask({ title: `Bedöm varukod för ${c.name}`, description: c.result?.specialist ?? `Förslag: ${fmt(c.result?.code)}. Granska och godkänn eller ändra.`, assigneeId: 'U2', priority: 'Hög', due: '2026-12-29', ref: { kind: 'product', id } })
      get().setClassify({ done: { ...get().classify.done, sent: true, saved: true } })
      get().toast('Ärendet är skickat till Elin Sandberg, tullspecialist.')
    },

    prepareScenario: (n) => {
      const st = get()
      const drop = (keep: (p: Product) => boolean) => { const products = get().products.filter(keep); set({ products, index: new Map(products.map((p, i) => [p.id, i])), counts: countProducts(products), dirty: new Set([...get().dirty].filter((id) => products.some((p) => p.id === id))) }) }
      if (n === 1) { drop((p) => !(p.source === 'AI-klassificering' && p.sku === 'KS-5000')); st.resetClassify('image') }
      if (n === 2) { lock.review++; lock.freight++; const docs = { ...st.docs }; delete docs[DEMO_SHIPMENT]; set({ docs, baselines: without(st.baselines, DEMO_SHIPMENT), bookings: without(st.bookings, DEMO_SHIPMENT), shipments: st.shipments.map((s) => (s.id === DEMO_SHIPMENT ? demoShipment(st.product('P00001')!) : s)), review: newReview() }) }
      if (n === 3) { drop((p) => p.source !== 'Dynamics 365'); set({ integrations: get().integrations.map((i) => (i.id === 'd365' ? { ...i, state: 'Tillgänglig i demo', history: [], mapping: undefined, selected: undefined } : i)), registryScan: { phase: 'idle', progress: 0, total: 0, found: {}, scope: 'erp' }, tasks: get().tasks.filter((t) => !(t.auto && t.title.includes('importerade'))) }) }
      if (n === 4) {
        const ids = get().products.filter((p) => p.family === 'led-arbetslampa' && p.source === 'Register').map((p) => p.id)
        get().patchProducts(ids, (p) => ({ ...p, code: '94054239', duty: tariff('94054239')?.duty ?? null, suggested: null, status: 'Verifierad', reason: 'Kod, material och ursprung kontrollerade', regulationId: undefined, erpSynced: true }))
        const original = generateShipments(get().products.filter((p) => /^P\d/.test(p.id)))
        const hit = new Set(ids)
        set({ regs: get().regs.map((r) => (r.id === SCENARIO_REG ? { ...structuredClone(REGULATIONS[0]) } : r)), notifications: get().notifications.filter((x) => !x.to.includes(SCENARIO_REG)), tasks: get().tasks.filter((t) => t.ref?.id !== SCENARIO_REG), shipments: get().shipments.map((s) => (s.lines.some((l) => hit.has(l.productId)) ? original.find((o) => o.id === s.id) ?? s : s)) })
      }
      if (n === 5) set({ roi: { ...ROI_DEFAULT } })
      if (n === 0) {
        // Snabbpresentationen: stolen i försändelsen saknar varukod i affärssystemet. Originalet sparas så att det kan läggas tillbaka.
        lock.review++; lock.classify++; lock.freight++
        const chair = st.product('P00001')!
        quickBackup ??= chair
        const docs = { ...st.docs }; delete docs[DEMO_SHIPMENT]
        st.patchProducts([chair.id], (p) => ({ ...p, code: null, suggested: null, duty: null, status: 'Saknar varukod', reason: 'Varukod saknas i affärssystemet', erpSynced: false, regulationId: undefined }))
        set({ docs, baselines: without(st.baselines, DEMO_SHIPMENT), bookings: without(st.bookings, DEMO_SHIPMENT), shipments: st.shipments.map((x) => (x.id === DEMO_SHIPMENT ? demoShipment(get().product('P00001')!) : x)), review: newReview(), classify: newClassify('image'), roi: { ...ROI_DEFAULT } })
      }
    },
    leaveScenario: (n) => {
      // Avbryts snabbpresentationen innan stolen har fått sin kod läggs originalet tillbaka, så att nyckeltalen stämmer.
      if (n !== 0 || !quickBackup) return
      const b = quickBackup
      quickBackup = null
      if (get().product(b.id)?.status === 'Saknar varukod') { lock.classify++; get().patchProducts([b.id], () => b); set({ classify: newClassify('image') }) }
    },
    reset: async () => {
      lock.classify++; lock.review++; lock.freight++; quickBackup = null
      await idbKeys().then((ks) => delMany(ks.filter((k) => String(k).startsWith('clearport-demo-') || String(k).startsWith('file:')))).catch(() => {})
      setDisplayCurrency('SEK')
      set({ ...seed(), classify: newClassify(), review: newReview(), registryScan: { phase: 'idle', progress: 0, total: 0, found: {}, scope: 'register' }, demo: { open: false, scenario: null, step: 0, startedAt: 0, busy: false }, assistantOpen: false })
      get().toast('Demon är återställd till ursprungsläget.')
    },
    hydrate: async () => {
      try {
        const x = await idbGet<Saved>(KEY)
        if (x) {
          const base = get().products, map = new Map<string, Product>()
          // Tullsatsen läses om, så att sparade produkter får satsen ur den tulldata som följer med appen
          const saved = x.products.map((p) => (p.code ? { ...p, duty: tariff(p.code)?.duty ?? null } : p))
          for (const p of saved) map.set(p.id, p)
          const products = [...saved.filter((p) => !get().index.has(p.id)), ...base.map((p) => map.get(p.id) ?? p)]
          const { products: _p, ...rest } = x
          setDisplayCurrency(x.settings.currency)
          set({ ...rest, products, index: new Map(products.map((p, i) => [p.id, i])), counts: countProducts(products), dirty: new Set(map.keys()) })
        }
      } catch { /* Privat läge eller blockerad lagring: demon fungerar ändå, men ändringar sparas inte */ }
      set({ ready: true })
    },
  }
})
export const profileForFamily = (family: string) => { const m: Record<string, string> = { kontorsstol: 'kontorsstol', troja: 'bomullstroja', 'led-arbetslampa': 'led', stege: 'stege', laptop: 'laptop', skrivbord: 'skrivbord', skor: 'skor', vattenflaska: 'flaska', termos: 'flaska', horlurar: 'horlurar', handske: 'handskar' }; return m[family] ?? `fam:${family}` }
export type { Profile }

const PERSIST = ['shipments', 'docs', 'customFindings', 'baselines', 'bookings', 'regs', 'tasks', 'notifications', 'audit', 'comments', 'integrations', 'settings', 'roi', 'live', 'userId', 'unit'] as const
type Saved = Pick<State, (typeof PERSIST)[number]> & { products: Product[] }
let timer: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (!s.ready || (s.products === prev.products && PERSIST.every((k) => s[k] === prev[k]))) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    const st = useStore.getState()
    const data = { ...Object.fromEntries(PERSIST.map((k) => [k, st[k]])), products: [...st.dirty].map((id) => st.product(id)).filter(Boolean) } as Saved
    data.audit = data.audit.slice(0, 1500)
    idbSet(KEY, data).catch(() => {})
  }, 350)
})
/** Försändelser i vald enhet. */
export const inUnit = (s: Shipment, unit: State['unit']) => unit === 'Alla' || s.unit === unit
export const sameKn = (a?: string | null, b?: string | null) => kn8(a) === kn8(b)
