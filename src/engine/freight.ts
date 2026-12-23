import { COUNTRIES } from '@/data/nomenclature'
import { party } from '@/data/parties'
import type { BookingRequest, DocRecord, FindingCode, FreightBooking, Mode, Party, Product, Shipment } from '@/data/types'
import { addDays, DEMO_TODAY } from '@/lib/date'
import { formNumber, num, parseNumber } from '@/lib/format'
import { activeDocs, DOC, reviewDocuments, weightOf } from './documents'

/** Vem som ordnar huvudtransporten enligt Incoterms 2020: köparen vid E- och F-villkor, annars säljaren. */
const BUYER_TERMS = ['EXW', 'FCA', 'FAS', 'FOB']
export const termOf = (s: Shipment, docs: DocRecord[]) => (activeDocs(docs).find((d) => d.type === 'invoice')?.fields.incoterm || s.incoterm).trim().slice(0, 3).toUpperCase()
export const weBook = (s: Shipment, term = s.incoterm) => BUYER_TERMS.includes(term) === (s.direction === 'Import')

/** Fel som gör att transportören skulle få fel uppgifter. De stoppar bokningen även när de bara är varningar. */
const BOOKING_CODES: FindingCode[] = ['BRUTTOVIKT', 'KOLLIN', 'PARTER', 'BESKRIVNING', 'KLASSIFICERING']
/** Varor som ofta innehåller litiumbatterier och därför kan vara farligt gods. Bara en påminnelse, inte en bedömning. */
const BATTERY = ['laptop', 'horlurar', 'borrmaskin', 'mus']
export const mayHaveBattery = (products: Product[]) => products.filter((p) => BATTERY.includes(p.family))

export interface Blocker { title: string; text: string; review?: boolean }
/** Det som måste vara klart innan frakten kan bokas. Transportdokument krävs inte, eftersom de utfärdas efter bokningen. */
export function bookingBlockers(s: Shipment, docs: DocRecord[], products: Product[]): Blocker[] {
  if (s.status === 'Under transport' || s.status === 'Levererad') return [{ title: 'Transporten har redan avgått', text: 'Frakten går inte att boka i efterhand.' }]
  const term = termOf(s, docs)
  if (!weBook(s, term)) return [{ title: `${s.direction === 'Import' ? 'Säljaren' : 'Köparen'} bokar frakten`, text: `Enligt leveransvillkoret ${term} ordnar ${party(s.direction === 'Import' ? s.supplierId : s.customerId).name} transporten. Ni ska därför inte boka den här.` }]
  const act = activeDocs(docs), out: Blocker[] = []
  const absent = (['invoice', 'packing'] as const).filter((t) => !act.some((d) => d.type === t))
  if (absent.length) out.push({ title: `${absent.map((t, i) => (i ? DOC[t].sv.toLowerCase() : DOC[t].sv)).join(' och ')} saknas`, text: 'Vikt, kollin och varor i bokningen hämtas från dokumenten.', review: true })
  else {
    const g = goodsFrom(docs)
    if (!(g.grossKg > 0)) out.push({ title: 'Bruttovikten saknas', text: 'Ange den i packlistan.', review: true })
    if (!(g.packages > 0)) out.push({ title: 'Antal kollin saknas', text: 'Ange det i packlistan.', review: true })
    if (!g.description.trim()) out.push({ title: 'Varubeskrivningen saknas', text: 'Ange den i fakturan.', review: true })
    if (!g.hsCodes.length) out.push({ title: 'Varukoden saknas', text: 'Ange den i fakturan.', review: true })
    const wrong = partyDrift(s, act)
    if (wrong.length) out.push({ title: 'Parterna stämmer inte med försändelsen', text: `${wrong.map((w) => `${w.label}: dokumenten anger ${w.now}, försändelsen har ${w.booked}`).join('. ')}. Rätta dokumenten eller skapa en försändelse med rätt parter.`, review: true })
  }
  if (!s.reviewed) out.push({ title: 'Dokumenten är inte granskade', text: 'Granska dem först, så att transportören får rätt uppgifter.', review: true })
  else if (s.recheck) out.push({ title: 'Ny kontroll krävs', text: `${s.recheck}. Granska dokumenten igen.`, review: true })
  // Kontrolleras mot dokumenten som de ser ut nu, inte mot den senaste sparade granskningen.
  const settled = new Set(s.findings.filter((f) => f.state === 'Åtgärdad').map((f) => f.id))
  const { findings } = reviewDocuments({ docs: act, products, required: [], expectedNet: weightOf(s, products), expected: s.lines.map((l, i) => ({ sku: products[i]?.sku ?? '', qty: l.qty })).filter((x) => x.sku) })
  const bad = findings.filter((f) => (f.severity === 'Kritiskt fel' || BOOKING_CODES.includes(f.code)) && !settled.has(f.id))
  if (bad.length) out.push({ title: bad.length === 1 ? 'Ett fel i dokumenten stoppar bokningen' : `${bad.length} fel i dokumenten stoppar bokningen`, text: `${bad.map((f) => f.title).join('. ')}.`, review: true })
  return out
}

const plain = (x: string) => x.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()
/** Parter i fakturan och packlistan som inte är försändelsens parter. Dokumenten skriver namn, ort och land i samma fält. */
function partyDrift(s: Shipment, docs: DocRecord[]) {
  const own = activeDocs(docs).filter((d) => d.type === 'invoice' || d.type === 'packing')
  return ([['Säljare', 'seller', seller(s).name], ['Köpare', 'buyer', party(s.customerId).name]] as const).flatMap(([label, k, name]) => {
    const odd = own.find((d) => !`${plain(d.fields[k] ?? '')} `.startsWith(`${plain(name)} `))
    return odd ? [{ label, booked: name, now: odd.fields[k]?.trim() || 'ingen uppgift' }] : []
  })
}

/** Godsuppgifter ur de gällande dokumenten. Packlistan går före fakturan för vikt och kollin. */
export function goodsFrom(docs: DocRecord[]): BookingRequest['goods'] {
  const act = activeDocs(docs), inv = act.find((d) => d.type === 'invoice'), pack = act.find((d) => d.type === 'packing')
  const first = (k: 'grossWeight' | 'packages') => pack?.fields[k] || inv?.fields[k]
  return {
    description: inv?.fields.description || pack?.fields.description || '', packages: parseNumber(first('packages')) ?? 0, packageType: (first('packages') ?? '').replace(/[\d\s.,]/g, '') || 'packages',
    grossKg: parseNumber(first('grossWeight')) ?? 0, hsCodes: (inv?.fields.hsCode ?? '').split(',').map((x) => x.trim()).filter(Boolean), invoiceNo: inv?.fields.docNo ?? '', packingListNo: pack?.fields.docNo ?? '',
  }
}

export interface FreightForm { carrierId: string; date: string; pickup: string; delivery: string; volume: string; dangerous: '' | 'nej' | 'ja'; note: string }
/** Registret har bara ort. Gatuadressen är en påhittad demoadress som användaren kan ändra. */
const street = (p: Party) => `${p.country === 'SE' ? 'Demogatan' : 'Demo Street'} ${Number(p.id.slice(1)) + 1}, ${p.city}`
const seller = (s: Shipment) => party(s.direction === 'Export' ? 'K00' : s.supplierId)
export function formFor(s: Shipment, term: string, carrierId: string, last?: BookingRequest): FreightForm {
  const etd = s.etd > DEMO_TODAY ? s.etd : addDays(DEMO_TODAY, 1), keep = last && last.date >= DEMO_TODAY && last.date <= etd
  return {
    carrierId: last?.carrierId ?? carrierId, date: keep ? last.date : etd, volume: last ? String(last.volumeM3).replace('.', ',') : '', dangerous: '', note: last?.note ?? '',
    pickup: last?.sender.address ?? (term === 'FOB' || term === 'FAS' ? `Hamnen i ${s.fromPlace}` : street(seller(s))), delivery: last?.receiver.address ?? street(party(s.customerId)),
  }
}
export function formErrors(f: FreightForm, s: Shipment, carriers: string[]): Partial<Record<keyof FreightForm, string>> {
  const e: Partial<Record<keyof FreightForm, string>> = {}
  if (!carriers.includes(f.carrierId)) e.carrierId = 'Välj transportör.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) e.date = 'Ange datum.'
  else if (f.date < DEMO_TODAY) e.date = 'Datumet har redan passerat.'
  else if (s.etd >= DEMO_TODAY && f.date > s.etd) e.date = 'Datumet ligger efter försändelsens beräknade avgång.'
  if (!f.pickup.trim()) e.pickup = 'Ange var godset hämtas.'
  if (!f.delivery.trim()) e.delivery = 'Ange var godset lämnas.'
  if (/-/.test(f.volume) || !((formNumber(f.volume) ?? 0) > 0)) e.volume = 'Ange volymen i kubikmeter.'
  if (!f.dangerous) e.dangerous = 'Svara ja eller nej.'
  else if (f.dangerous === 'ja') e.dangerous = 'Farligt gods kräver en särskild deklaration och bokas direkt med transportören.'
  return e
}
/** Bokningen som skickas till transportören. Samma uppgifter som i dokumenten, plus det användaren har angett. */
export function bookingRequest(s: Shipment, docs: DocRecord[], f: FreightForm): BookingRequest {
  const side = (p: Party, address: string) => ({ name: p.name, address: address.trim(), country: p.country, contact: p.contact, email: p.email })
  return {
    shipmentId: s.id, carrierId: f.carrierId, mode: s.mode, incoterm: termOf(s, docs), date: f.date, from: `${s.fromPlace}, ${COUNTRIES[s.from]?.en ?? s.from}`, to: `${s.toPlace}, ${COUNTRIES[s.to]?.en ?? s.to}`,
    sender: side(seller(s), f.pickup), receiver: side(party(s.customerId), f.delivery), goods: goodsFrom(docs), volumeM3: formNumber(f.volume) ?? 0, dangerousGoods: false, note: f.note.trim(),
  }
}

export const packagesText = (g: BookingRequest['goods']) => `${num(g.packages)} ${{ pallets: 'pallar', cartons: 'kartonger', packages: 'kollin' }[g.packageType] ?? g.packageType}`
export const activeBooking = (bs?: FreightBooking[]) => bs?.find((b) => b.status === 'Bokad')
/** Skillnader mellan det som bokades och det som dokumenten anger nu. */
export function bookingDrift(b: FreightBooking, s: Shipment, docs: DocRecord[]): { label: string; booked: string; now: string }[] {
  const a = b.request, g = goodsFrom(docs)
  const rows: [string, string, string][] = [
    ['Antal kollin', packagesText(a.goods), packagesText(g)], ['Bruttovikt', `${a.goods.grossKg} kg`, `${g.grossKg} kg`], ['Varukod', a.goods.hsCodes.join(', '), g.hsCodes.join(', ')],
    ['Varubeskrivning', a.goods.description, g.description], ['Leveransvillkor', a.incoterm, termOf(s, docs)],
  ]
  return [...rows.filter(([, x, y]) => x !== y).map(([label, booked, now]) => ({ label, booked: booked || 'Saknas', now: now || 'Saknas' })), ...partyDrift(s, docs)]
}
export const MODE_DATE: Record<Mode, string> = { Sjöfrakt: 'Önskad avgång', Flygfrakt: 'Önskad hämtning', Vägtransport: 'Önskad hämtning', Järnväg: 'Önskad hämtning' }
