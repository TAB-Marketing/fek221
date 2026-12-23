import { addDays, DEMO_TODAY } from '@/lib/date'
import { code as fmtCode, formNumber, num, parseNumber } from '@/lib/format'
import { COUNTRIES, country, countryFromText, isEu, kn8, tariff } from '@/data/nomenclature'
import { party } from '@/data/parties'
import { FAMILY } from '@/data/products'
import type { Check, DocLine, DocRecord, DocType, FieldKey, Finding, FindingCode, FindingRef, Product, Shipment } from '@/data/types'

export const DOC: Record<DocType, { sv: string; def: string; en: string; short: string }> = {
  invoice: { sv: 'Handelsfaktura', def: 'fakturan', en: 'COMMERCIAL INVOICE', short: 'Faktura' },
  packing: { sv: 'Packlista', def: 'packlistan', en: 'PACKING LIST', short: 'Packlista' },
  bl: { sv: 'Konossement', def: 'konossementet', en: 'BILL OF LADING', short: 'Konossement' },
  spec: { sv: 'Produktblad', def: 'produktbladet', en: 'PRODUCT DATA SHEET', short: 'Produktblad' },
  coo: { sv: 'Ursprungsintyg', def: 'ursprungsintyget', en: 'CERTIFICATE OF ORIGIN', short: 'Ursprungsintyg' },
  cmr: { sv: 'CMR-fraktsedel', def: 'fraktsedeln', en: 'CMR CONSIGNMENT NOTE', short: 'CMR' },
  import: { sv: 'Importdeklaration', def: 'importdeklarationen', en: 'IMPORT DECLARATION (DRAFT)', short: 'Import' },
  export: { sv: 'Exportdeklaration', def: 'exportdeklarationen', en: 'EXPORT DECLARATION (DRAFT)', short: 'Export' },
  cert: { sv: 'Produktcertifikat', def: 'certifikatet', en: 'PRODUCT CERTIFICATE', short: 'Certifikat' },
  permit: { sv: 'Import- eller exporttillstånd', def: 'tillståndet', en: 'IMPORT/EXPORT LICENCE', short: 'Tillstånd' },
}
export const DOC_TYPES = Object.keys(DOC) as DocType[]
export const FIELD: Record<FieldKey, { sv: string; en: string }> = {
  docNo: { sv: 'Dokumentnummer', en: 'Document No' }, date: { sv: 'Datum', en: 'Date' }, seller: { sv: 'Säljare', en: 'Seller' }, buyer: { sv: 'Köpare', en: 'Buyer' },
  article: { sv: 'Artikelnummer', en: 'Article No' }, description: { sv: 'Varubeskrivning', en: 'Description of goods' }, quantity: { sv: 'Antal produkter', en: 'Quantity' },
  netWeight: { sv: 'Nettovikt', en: 'Net weight' }, grossWeight: { sv: 'Bruttovikt', en: 'Gross weight' }, packages: { sv: 'Antal kollin', en: 'Number of packages' },
  origin: { sv: 'Ursprungsland', en: 'Country of origin' }, hsCode: { sv: 'Varukod', en: 'HS code' }, unitPrice: { sv: 'Pris per enhet', en: 'Unit price' }, total: { sv: 'Totalbelopp', en: 'Total amount' },
  currency: { sv: 'Valuta', en: 'Currency' }, incoterm: { sv: 'Leveransvillkor', en: 'Terms of delivery' }, portLoad: { sv: 'Lastningsplats', en: 'Port of loading' }, portDischarge: { sv: 'Lossningsplats', en: 'Port of discharge' },
  container: { sv: 'Container', en: 'Container No' }, material: { sv: 'Material', en: 'Material' }, features: { sv: 'Funktion', en: 'Features' },
}
/** Vilka fält varje dokumenttyp innehåller, i den ordning de visas. */
export const DOC_FIELDS: Record<DocType, FieldKey[]> = {
  invoice: ['docNo', 'date', 'seller', 'buyer', 'incoterm', 'article', 'description', 'hsCode', 'origin', 'quantity', 'packages', 'unitPrice', 'netWeight', 'grossWeight', 'total', 'currency'],
  packing: ['docNo', 'date', 'seller', 'buyer', 'article', 'description', 'origin', 'quantity', 'packages', 'netWeight', 'grossWeight'],
  bl: ['docNo', 'date', 'seller', 'buyer', 'portLoad', 'portDischarge', 'container', 'description', 'packages', 'grossWeight'],
  spec: ['docNo', 'date', 'seller', 'article', 'description', 'material', 'features', 'origin'],
  coo: ['docNo', 'date', 'seller', 'buyer', 'article', 'description', 'origin', 'quantity'],
  cmr: ['docNo', 'date', 'seller', 'buyer', 'portLoad', 'portDischarge', 'description', 'packages', 'grossWeight'],
  import: ['docNo', 'date', 'seller', 'buyer', 'hsCode', 'origin', 'quantity', 'netWeight', 'grossWeight', 'packages', 'total', 'currency'],
  export: ['docNo', 'date', 'seller', 'buyer', 'hsCode', 'origin', 'quantity', 'netWeight', 'grossWeight', 'packages', 'total', 'currency'],
  cert: ['docNo', 'date', 'seller', 'article', 'description', 'material'],
  permit: ['docNo', 'date', 'buyer', 'hsCode', 'origin', 'quantity'],
}
const PLACE: Partial<Record<FieldKey, string>> = {
  docNo: 'Dokumenthuvud', date: 'Dokumenthuvud', seller: 'Avsändarblock, överst till vänster', buyer: 'Mottagarblock, överst till höger', incoterm: 'Leveransblock',
  article: 'Varurad 1, artikelnummer', description: 'Varurad 1, varubeskrivning', hsCode: 'Varurad 1, varukod', origin: 'Varurad 1, ursprung', quantity: 'Varurad 1, antal',
  unitPrice: 'Varurad 1, pris', packages: 'Summering, antal kollin', netWeight: 'Summering, nettovikt', grossWeight: 'Summering, bruttovikt', total: 'Summering, totalbelopp', currency: 'Summering, valuta',
}
export const locationOf = (d: DocRecord, field: FieldKey) => {
  const b = d.boxes?.[field]
  if (b) return `Sida ${b.page}, ${b.y < 0.33 ? 'övre' : b.y < 0.66 ? 'mellersta' : 'nedre'} delen`
  return d.source === 'Uppladdad' ? 'Manuellt angivet värde' : `Sida 1, ${(PLACE[field] ?? FIELD[field].sv).toLowerCase()}`
}

const EN: Record<string, string> = {
  kontorsstol: 'Office chair, swivel, height adjustable, metal base, textile upholstery', konferensstol: 'Conference chair, metal frame, upholstered', skrivbord: 'Electric height adjustable office desk, steel frame', forvaring: 'Office storage cabinet, sheet steel',
  tramobel: 'Wooden shelving unit for interior use', tshirt: 'T-shirt, knitted, cotton', troja: 'Sweatshirt, knitted, cotton, men', skjorta: 'Shirt, woven, cotton, men', arbetsklader: 'Work trousers, polyester and cotton', handduk: 'Terry towel, cotton',
  'led-panel': 'LED panel luminaire, plastic housing', bordslampa: 'LED desk lamp, aluminium', 'led-arbetslampa': 'LED work light, aluminium housing, mains powered', stege: 'Step ladder, aluminium', laptop: 'Portable computer, below 10 kg', skarm: 'Computer monitor, LCD',
  tangentbord: 'Computer keyboard, USB', mus: 'Computer mouse, wireless', horlurar: 'Wireless headphones with microphone', skor: 'Leather shoes, rubber outer sole, men', termos: 'Vacuum flask, stainless steel', vattenflaska: 'Water bottle, stainless steel, single wall',
  porslin: 'Porcelain mug for table use', handske: 'Protective gloves, knitted, nitrile coated', hjalm: 'Safety helmet, ABS plastic', glasogon: 'Safety glasses, polycarbonate lens', tang: 'Combination pliers, alloy steel', nyckel: 'Combination wrench, alloy steel',
  mejsel: 'Screwdriver, steel and plastic', borrmaskin: 'Cordless drill driver, battery powered', block: 'Notebook, paper, bound', penna: 'Ballpoint pen, plastic and metal', brevkorg: 'Letter tray, polystyrene', kartong: 'Corrugated cardboard box',
  plastpase: 'Plastic bag, polyethylene', ryggsack: 'Computer backpack, polyester', gym: 'Exercise band, natural latex',
}

export const requiredDocs = (s: Pick<Shipment, 'mode' | 'from' | 'to' | 'id'>): DocType[] => {
  if (s.id === DEMO_SHIPMENT) return ['invoice', 'packing', 'bl', 'spec']
  const transport: DocType[] = s.mode === 'Sjöfrakt' ? ['bl'] : s.mode === 'Vägtransport' ? ['cmr'] : []
  return ['invoice', 'packing', ...transport, ...(isEu(s.from) && isEu(s.to) ? [] : (['coo'] as DocType[]))]
}
export const DEMO_SHIPMENT = 'CP-2026-0847'

export const weightOf = (s: Shipment, products: Product[]) => s.lines.reduce((sum, l, i) => sum + l.qty * (products[i]?.weight ?? 1), 0)
const kg = (n: number) => `${num(n)} kg`

/** Vilka uppgifter varje dokumenttyp redovisar per varurad. Transportdokument anger bara sammanlagda uppgifter. */
/**
 * Raderna som ska visas i dokumentet. Flera produkter visas alltid som rader. En ensam rad visas
 * när den bär en uppgift som dokumentets huvud saknar, till exempel varukoden i ett ursprungsunderlag.
 */
export const shownLines = (d: Pick<DocRecord, 'type' | 'lines'>): DocLine[] | null => {
  const cols = LINE_FIELDS[d.type]
  if (!cols || !d.lines?.length) return null
  const head = DOC_FIELDS[d.type] as string[]
  return d.lines.length > 1 || cols.some((k) => k !== 'amount' && !head.includes(k) && d.lines![0][k]) ? d.lines : null
}
export const LINE_FIELDS: Partial<Record<DocType, (keyof DocLine)[]>> = {
  invoice: ['article', 'description', 'hsCode', 'origin', 'quantity', 'unitPrice', 'amount'],
  packing: ['article', 'description', 'origin', 'quantity', 'netWeight'],
  coo: ['article', 'description', 'hsCode', 'origin', 'quantity'],
  import: ['article', 'hsCode', 'origin', 'quantity', 'netWeight'],
  export: ['article', 'hsCode', 'origin', 'quantity', 'netWeight'],
}
export const LINE_LABEL: Record<keyof DocLine, string> = { article: 'Article No', description: 'Description of goods', hsCode: 'HS code', origin: 'Country of origin', quantity: 'Quantity', unitPrice: 'Unit price', netWeight: 'Net weight', amount: 'Amount' }
const money = (n: number) => { const [i, d] = n.toFixed(2).split('.'); return `${num(Number(i))}.${d}` }
/** Vikt som den skrivs i ett engelskt dokument: en decimal med punkt när det behövs. */
/** Vikt med en decimal. Under ett kilo behålls två decimaler, så att en liten vikt inte blir noll. */
const weight = (n: number) => { if (n > 0 && n < 1 && Math.abs(Math.round(n * 10) / 10 - n) > 1e-9) return `${n.toFixed(2)} kg`; const r = Math.round(n * 10) / 10; return `${Number.isInteger(r) ? num(r) : `${num(Math.floor(r))}.${Math.round((r - Math.floor(r)) * 10)}`} kg` }
const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]
/** Kollin anges som pallar när godset är tungt nog för det, annars som kartonger. */
const packUnit = (net: number, packages: number) => (packages > 0 && net / packages < 60 ? 'cartons' : 'pallets')
/** Sammanlagda uppgifter räknade ur raderna. Ett dokuments huvud ska alltid gå att härleda så här. */
export function totalsOf(lines: DocLine[], currency = '', /** Frakt, moms och rabatt som ingår i totalbeloppet. */ extra = 0) {
  const sum = (k: keyof DocLine) => lines.reduce((a, l) => a + (parseNumber(l[k]) ?? 0), 0)
  return {
    article: uniq(lines.map((l) => l.article)).join(', '), description: uniq(lines.map((l) => l.description)).join('; '), hsCode: uniq(lines.map((l) => l.hsCode)).join(', '), origin: uniq(lines.map((l) => l.origin)).join(', '),
    quantity: `${num(sum('quantity'))} pcs`, netWeight: weight(sum('netWeight')), total: `${money(sum('amount') + extra)} ${currency}`.trim(), unitPrice: lines.length === 1 ? lines[0].unitPrice : 'See line items',
  }
}
const TWO_WAYS = /kan läsas både/
/** Sant när en frakt, moms eller rabatt i dokumentet kan läsas på två sätt. */
export const unsureCharge = (issues: string[]) => issues.some((x) => TWO_WAYS.test(x) && !x.startsWith('Rad '))
const ROW_NUMBERS = [['quantity', 'antalet'], ['unitPrice', 'priset'], ['netWeight', 'nettovikten'], ['amount', 'beloppet']] as const
/** Sant när dokumentets rader anger talet, även om det saknas i någon rad. */
const usesNumber = (issues: string[], lines: DocLine[], k: keyof DocLine, sv: string) => lines.some((l) => parseNumber(l[k]) !== null) || issues.some((x) => x.startsWith('Rad ') && x.includes(`: ${sv} `))
/** Kolumner som visas och går att rätta: dokumenttypens egna och de tal som just det här dokumentet anger, till exempel vikt på en faktura. */
export const rowColumns = (type: DocType, issues: string[], lines: DocLine[]): (keyof DocLine)[] | undefined => {
  const own = LINE_FIELDS[type]
  return own && [...own, ...ROW_NUMBERS.filter(([k, sv]) => !own.includes(k) && usesNumber(issues, lines, k, sv)).map(([k]) => k)]
}
/** Varningar som står kvar när en människa har sparat uppgifterna. Ett tvetydigt tal som inte har skrivits om är fortfarande tvetydigt. */
export function openIssues(issues: string[], lines: DocLine[], chargeConfirmed: boolean): string[] {
  // Ett tal som saknas i en rad ger en ofullständig summa, även när någon har sparat utan att fylla i det
  const missing = ROW_NUMBERS.flatMap(([k, sv]) => (
    usesNumber(issues, lines, k, sv) ? lines.flatMap((l, i) => (parseNumber(l[k]) === null ? [`Rad ${i + 1} (${l.article || l.description.slice(0, 30) || 'utan namn'}): ${sv} saknas.`] : [])) : []
  ))
  return [...issues.filter((x) => {
    if (!TWO_WAYS.test(x)) return false
    if (!x.startsWith('Rad ')) return !chargeConfirmed
    const v = x.match(/(?:: |vikten )([\d.,\s]+)[^:]* kan läsas både/)?.[1].trim()
    return !!v && lines.some((l) => [l.quantity, l.unitPrice, l.netWeight, l.amount].some((c) => c.startsWith(v)))
  }), ...missing]
}
/**
 * Räknar om de summor som kommer från raderna när en människa har ändrat ett uppladdat dokument. En summa som står
 * i dokumentet, eller som människan har skrivit själv, behålls och räknas inte längre som beräknad.
 */
export function refreshTotals(fields: DocRecord['fields'], before: DocRecord, lines: DocLine[], extra = before.reading?.extra): { fields: DocRecord['fields']; derived: FieldKey[] } {
  const all = { ...fields }, derived: FieldKey[] = []
  if (!lines.length) return { fields: all, derived }
  const sums = totalsOf(lines, fields.currency ?? '', extra)
  for (const [k, l] of [['quantity', 'quantity'], ['netWeight', 'netWeight'], ['total', 'amount']] as const) {
    const untouched = before.reading?.derived?.includes(k) && all[k] === before.fields[k]
    if ((untouched || !all[k]?.trim()) && lines.some((x) => x[l])) { all[k] = sums[k]; derived.push(k) } else if (untouched) delete all[k]
  }
  return { fields: all, derived }
}
/** Ändrar fält i ett dokument. Har dokumentet en enda varurad följer raden med, så att rad och huvud inte kan skilja sig. */
export function patchDoc(d: DocRecord, patch: Partial<Record<FieldKey, string>>): DocRecord {
  const fields = { ...d.fields, ...patch }, derived = d.reading?.derived?.filter((k) => patch[k] === undefined || patch[k] === d.fields[k])
  // En summa som har rättats är inte längre räknad ur raderna
  if (d.reading?.derived) d = { ...d, reading: { ...d.reading, derived } }
  if (d.lines?.length !== 1) return { ...d, fields }
  const line = { ...d.lines[0] }
  for (const k of ['article', 'description', 'hsCode', 'origin', 'quantity', 'unitPrice', 'netWeight'] as const) if (patch[k] !== undefined) line[k] = patch[k]!
  // Frakt, moms och rabatt ingår i totalbeloppet men inte i varans belopp
  const extra = d.reading?.extra ?? 0, total = parseNumber(patch.total)
  if (patch.total !== undefined) line.amount = extra && total !== null ? money(total - extra) : patch.total.replace(/\s*[A-Z]{3}$/, '')
  return { ...d, fields, lines: [line] }
}

/** Bygger försändelsens originaldokument ur försändelsedata. Avvikelser i `inject` läggs in i rätt dokument. */
export function buildDocs(s: Shipment, products: Product[], clean = false): DocRecord[] {
  const has = (c: FindingCode) => !clean && s.inject.includes(c)
  const demo = s.id === DEMO_SHIPMENT
  const seller = s.direction === 'Export' ? party('K00') : party(s.supplierId)
  const buyer = party(s.customerId)
  const p0 = products[0]
  const fam = FAMILY.get(p0?.family ?? '')
  const qty = s.lines.reduce((a, l) => a + l.qty, 0)
  const net = Math.round(weightOf(s, products))
  const gross = demo ? 7300 : Math.round(net * 1.11 + s.packages * 4)
  const cur = 'USD'
  const totalUsd = demo ? 23_400 : Math.round(s.value / 9.5)
  const skus = products.map((p) => p.sku).join(', ')
  const codes = [...new Set(products.map((p) => fmtCode(kn8(p.code ?? FAMILY.get(p.family)?.code))))].join(', ')
  const origins = [...new Set(products.map((p) => COUNTRIES[p.origin ?? s.from]?.en ?? 'China'))].join(', ')
  const desc = demo ? 'Office chair Ergo 300, swivel, height adjustable (gas lift), steel and aluminium base, textile upholstery' : products.map((p) => EN[p.family] ?? p.name).join('; ')
  const n = s.id.slice(-4)
  // Handlingarna finns före avgång. De kan därför inte vara daterade senare än demons datum.
  const before = (iso: string, cap: string) => (iso < cap ? iso : cap)
  const issued = before(addDays(s.etd, -6), addDays(DEMO_TODAY, demo ? -1 : -7))
  const shipped = before(addDays(s.etd, -1), addDays(DEMO_TODAY, demo ? 0 : -6))
  const common = {
    seller: `${seller.name}, ${seller.city}, ${COUNTRIES[seller.country]?.en}`, buyer: `${buyer.name}, ${buyer.city}, ${COUNTRIES[buyer.country]?.en}`,
    article: skus, description: desc, quantity: `${num(qty)} pcs`, netWeight: kg(net), grossWeight: kg(gross), packages: `${s.packages} pallets`, origin: origins, hsCode: codes,
    unitPrice: products.length > 1 ? 'See line items' : `${(totalUsd / qty).toFixed(totalUsd / qty < 20 ? 4 : 2)} ${cur}`, total: `${num(totalUsd)}.00 ${cur}`, currency: cur, incoterm: `${s.incoterm} ${s.incoterm === 'FOB' ? s.fromPlace : s.toPlace}`,
    portLoad: s.fromPlace, portDischarge: s.toPlace, container: `CPDU ${String(400000 + Number(n) * 37).slice(0, 6)}-${Number(n) % 10} (fictitious)`,
    material: p0?.material ?? '', features: demo ? 'Swivel 360°, seat height adjustable 42–54 cm (gas lift), upholstered seat and back, office use' : fam?.usage ?? '',
  }
  // En rad per produkt. Beloppet fördelas efter antal och pris, och radernas summa är fakturans totalbelopp.
  const share = s.lines.map((l, i) => l.qty * (products[i]?.price ?? 1)), shareSum = share.reduce((a, b) => a + b, 0) || 1
  const lines: DocLine[] = products.map((p, i) => {
    const q = s.lines[i].qty, unit = products.length === 1 ? totalUsd / q : Math.max(0.01, Math.round(((totalUsd * share[i]) / shareSum / q) * 100) / 100)
    return {
      article: p.sku, description: products.length === 1 ? desc : EN[p.family] ?? p.name, hsCode: fmtCode(kn8(p.code ?? FAMILY.get(p.family)?.code)), origin: COUNTRIES[p.origin ?? s.from]?.en ?? 'China',
      quantity: `${num(q)} pcs`, unitPrice: products.length === 1 ? common.unitPrice : `${unit.toFixed(2)} ${cur}`, netWeight: products.length === 1 ? kg(net) : weight(q * p.weight), amount: products.length === 1 ? `${num(totalUsd)}.00` : money(q * unit),
    }
  })
  if (lines.length > 1) Object.assign(common, { total: totalsOf(lines, cur).total, packages: `${s.packages} ${packUnit(net, s.packages)}` })
  const make = (type: DocType, no: string, dt: string, patch: Partial<Record<FieldKey, string>> = {}): DocRecord => {
    const all: Partial<Record<FieldKey, string>> = { ...common, docNo: no, date: dt }
    const cols = LINE_FIELDS[type]
    const base: DocRecord = {
      id: `${s.id}-${type}-v1`, shipmentId: s.id, type, version: 1, state: 'Original', source: 'Demo', createdAt: `${dt}T09:00:00`, createdBy: seller.name,
      fields: Object.fromEntries(DOC_FIELDS[type].map((k) => [k, all[k] ?? ''])),
      ...(cols && lines.length ? { lines: lines.map((l) => ({ ...l })) } : {}),
    }
    const own = Object.fromEntries(Object.entries(patch).filter(([k]) => DOC_FIELDS[type].includes(k as FieldKey)))
    return patchDoc(base, own)
  }
  const otherOrigin = common.origin.startsWith('Vietnam') ? 'China' : 'Vietnam'
  const alt = fam?.alt[0] && fam.alt[0] !== fam.code ? fam.alt[0] : null
  const docs: DocRecord[] = [
    make('invoice', `INV-${n}-26`, issued, {
      ...(has('KLASSIFICERING') && alt ? { hsCode: fmtCode(alt) } : {}),
      ...(has('BESKRIVNING') ? { description: demo ? 'Chairs' : 'Goods' } : {}),
      ...(has('BELOPP') ? { total: `${num(totalUsd + 1200)}.00 ${cur}` } : {}),
    }),
    make('packing', `PL-${n}-26`, issued, {
      ...(has('NETTOVIKT') ? { netWeight: demo ? '6 450 kg' : kg(net * 1.04) } : {}),
      ...(has('KOLLIN') ? { packages: `${s.packages - 1} pallets` } : {}),
      ...(has('URSPRUNG') ? { origin: otherOrigin } : {}),
      ...(has('ANTAL') ? { quantity: `${num(Math.max(1, qty - Math.ceil(qty * 0.02)))} pcs` } : {}),
    }),
  ]
  if (s.mode === 'Sjöfrakt') docs.push(make('bl', `CPBL${n}2611`, shipped))
  if (s.mode === 'Vägtransport') docs.push(make('cmr', `CMR-${n}-26`, shipped))
  if (demo) docs.push(make('spec', 'PDS-ERGO300-R4', '2026-09-02'))
  else if (!(isEu(s.from) && isEu(s.to))) docs.push(make('coo', `COO-${n}-26`, issued))
  return has('SAKNAT_DOKUMENT') ? docs.filter((d) => d.type !== (docs[docs.length - 1].type)) : docs
}

/** Senaste gällande version per dokumenttyp. Ej godkända utkast räknas inte in i granskningen. */
/** Underlag som ClearPort skapat för ett dokument som någon annan utfärdar. Det är inte det utfärdade dokumentet. */
export const isInstruction = (d: Pick<DocRecord, 'type' | 'source' | 'draftOnly'>) => d.type in DRAFT_ONLY && (d.source === 'Skapad' || d.draftOnly === true)
/** Dokument som krävs men saknas. Ett underlag räknas inte som det utfärdade dokumentet. */
export const missingDocs = (required: DocType[], active: DocRecord[]) => required.filter((t) => !active.some((d) => d.type === t && !isInstruction(d)))
export function activeDocs(docs: DocRecord[]): DocRecord[] {
  const out = new Map<string, DocRecord>()
  for (const d of docs) {
    if (d.state === 'Utkast') continue
    const prev = out.get(d.type)
    // Ett underlag som skapats här ersätter aldrig ett dokument som någon annan har utfärdat.
    if (prev && isInstruction(d) !== isInstruction(prev)) { if (isInstruction(prev)) out.set(d.type, d); continue }
    if (!prev || d.version >= prev.version) out.set(d.type, d)
  }
  return DOC_TYPES.flatMap((t) => out.get(t) ?? [])
}

const CRITICAL_TERMS: Record<string, { label: string; re: RegExp }[]> = {
  kontorsstol: [
    { label: 'svängbar', re: /swivel|svängbar|roterbar/i }, { label: 'höj- och sänkbar', re: /height|höj/i }, { label: 'stommens material', re: /steel|metal|alumin|wood|stål|metall|trä/i },
  ],
}
const lower = (s: string) => s.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim()

export interface ReviewInput { docs: DocRecord[]; products: Product[]; required: DocType[]; expectedNet?: number; /** Försändelsens rader. Med dem kontrolleras varje produkt för sig. */ expected?: { sku: string; qty: number }[] }

/**
 * Jämförelsemotorn. Läser bara fältvärdena i dokumenten och registret, aldrig några förbestämda fel.
 * Samma motor används för demoscenariot, övriga försändelser och egna uppladdade filer.
 */
export function reviewDocuments({ docs, products, required, expectedNet, expected }: ReviewInput): { checks: Check[]; findings: Finding[] } {
  const checks: Check[] = []
  const findings: Finding[] = []
  const by = (t: DocType) => docs.find((d) => d.type === t)
  const values = (f: FieldKey) => Object.fromEntries(docs.filter((d) => d.fields[f]).map((d) => [d.type, d.fields[f]!])) as Partial<Record<DocType, string>>
  const ref = (d: DocRecord, field: FieldKey, deviates: boolean): FindingRef => ({ docId: d.id, type: d.type, field, value: d.fields[field] || 'Uppgift saknas', location: locationOf(d, field), deviates })
  const names = (ts: DocRecord[]) => ts.map((d) => DOC[d.type].def).join(' och ')
  const p = products[0]
  const known = products.length > 0

  /** Hittar vilka dokument som avviker: i första hand mot registret, annars mot majoriteten. */
  const compare = (field: FieldKey, key: (v: string) => string | null, truth?: string | null, near?: (a: string, b: string) => boolean) => {
    const rows = docs.filter((d) => d.fields[field]).map((d) => ({ d, k: key(d.fields[field]!) })).filter((x): x is { d: DocRecord; k: string } => x.k !== null)
    const same = (a: string, b: string) => a === b || !!near?.(a, b)
    const tally = rows.map((x) => rows.filter((y) => y.k === x.k).length)
    const best = truth ?? (rows.length ? rows[tally.indexOf(Math.max(...tally))].k : null)
    const internal = rows.length > 1 && rows.some((x) => x.k !== rows[0].k)
    const dev = best === null ? [] : rows.filter((x) => (internal ? x.k !== rows.find((y) => same(y.k, best))?.k : !same(x.k, best)))
    return { rows, internal, dev: dev.map((x) => x.d), best }
  }
  const nkey = (v: string) => { const n = parseNumber(v); return n === null ? null : String(n) }

  const numeric = (field: FieldKey, fc: FindingCode, truth: number | null, unit: string, sev: Finding['severity'], text: { title: string; cons: string }) => {
    const c = compare(field, nkey, truth === null ? null : String(truth), (a, b) => Math.abs(Number(a) - Number(b)) <= Number(b) * 0.005)
    const bad = c.internal
    checks.push({ key: field, label: FIELD[field].sv, group: 'Mellan dokument', values: values(field), status: c.rows.length < 2 ? 'Ej kontrollerbar' : bad ? 'Fel' : 'Godkänd', finding: bad ? fc : undefined, note: c.rows.length < 2 ? 'Uppgiften finns i färre än två dokument' : undefined })
    if (!bad) return
    const dev = c.dev.length ? c.dev : [c.rows[c.rows.length - 1].d]
    const okRow = c.rows.find((x) => !dev.includes(x.d))
    const okVal = okRow ? okRow.d.fields[field]! : `${num(Number(c.best))} ${unit}`
    const evidence = truth !== null && known ? ` Produktregistret ger ${num(truth)} ${unit}, vilket talar för att ${names(dev)} är fel.` : ''
    findings.push({
      id: fc, code: fc, severity: sev, title: text.title,
      what: `${dev.map((d) => `${DOC[d.type].sv}: ${d.fields[field]}`).join('. ')}. Övriga dokument anger ${okVal}.${evidence}`,
      refs: c.rows.map((x) => ref(x.d, field, dev.includes(x.d))), registry: truth !== null && known ? `${num(truth)} ${unit}` : undefined,
      consequence: text.cons, recommendation: `Be leverantören bekräfta rätt värde och rätta ${names(dev)}. Troligt värde: ${okVal}.`,
      fix: dev.map((d) => ({ type: d.type, field, value: okVal })), state: 'Öppen',
    })
  }

  // --- Mellan dokument ---
  numeric('quantity', 'ANTAL', null, 'st', 'Kritiskt fel', { title: 'Antalet produkter skiljer sig', cons: 'Fel antal kan ge fel tullvärde och leda till att varorna hålls kvar för kontroll.' })
  numeric('netWeight', 'NETTOVIKT', expectedNet ? Math.round(expectedNet) : null, 'kg', 'Kritiskt fel', { title: 'Nettovikten skiljer sig mellan dokumenten', cons: 'Nettovikten deklareras per varupost. Motstridiga uppgifter kan ge fråga från tullmyndigheten, försening och rättelse i efterhand.' })
  numeric('grossWeight', 'BRUTTOVIKT', null, 'kg', 'Varning', { title: 'Bruttovikten skiljer sig mellan dokumenten', cons: 'Fel bruttovikt påverkar fraktkostnad, lastsäkring och transportdokumentets riktighet.' })
  numeric('packages', 'KOLLIN', null, 'kollin', 'Kritiskt fel', { title: 'Antalet kollin stämmer inte', cons: 'Avvikande kollital kan tolkas som saknat gods och stoppa utlämning i hamnen.' })

  {
    const c = compare('origin', (v) => v.split(',').map((x) => countryFromText(x) ?? lower(x)).sort().join('+'), known ? [...new Set(products.map((x) => x.origin).filter(Boolean))].sort().join('+') || null : null)
    const regDiff = !c.internal && known && c.dev.length > 0
    const bad = c.internal || regDiff
    checks.push({ key: 'origin', label: 'Ursprungsland', group: 'Mellan dokument', values: values('origin'), status: c.rows.length < 2 ? 'Ej kontrollerbar' : c.internal ? 'Fel' : 'Godkänd', finding: c.internal ? 'URSPRUNG' : undefined })
    if (known) checks.push({ key: 'originReg', label: 'Ursprung mot register', group: 'Mot produktregistret', values: values('origin'), registry: [...new Set(products.map((x) => country(x.origin)))].join(', '), status: !c.rows.length ? 'Ej kontrollerbar' : bad ? 'Fel' : 'Godkänd', finding: bad ? 'URSPRUNG' : undefined })
    if (bad) {
      const dev = c.dev.length ? c.dev : [c.rows[c.rows.length - 1].d]
      const good = c.rows.find((x) => !dev.includes(x.d))?.d.fields.origin ?? (p?.origin ? COUNTRIES[p.origin].en : '')
      findings.push({
        id: 'URSPRUNG', code: 'URSPRUNG', severity: 'Kritiskt fel', title: 'Motstridiga ursprungsuppgifter',
        what: `${dev.map((d) => `${DOC[d.type].sv} anger ${country(countryFromText(d.fields.origin!)) ?? d.fields.origin}`).join('. ')}. Övriga underlag anger ${country(countryFromText(good)) ?? good}.`,
        refs: c.rows.map((x) => ref(x.d, 'origin', dev.includes(x.d))), registry: known ? [...new Set(products.map((x) => country(x.origin)))].join(', ') : undefined,
        consequence: 'Ursprunget styr tullsats, förmånsbehandling, antidumpningstull och eventuella restriktioner. Fel ursprung kan leda till efterdebitering.',
        recommendation: 'Begär ursprungsintyg eller tillverkardeklaration och rätta det dokument som avviker.',
        fix: dev.map((d) => ({ type: d.type, field: 'origin', value: good })), state: 'Öppen',
      })
    }
  }
  const textCheck = (field: FieldKey, fc: FindingCode, title: string, cons: string, head: boolean) => {
    const c = compare(field, (v) => lower(head ? v.split(',')[0].replace(/\b(co|ltd|ab|gmbh|as|inc|llc)\b/gi, '') : v))
    checks.push({ key: field, label: FIELD[field].sv, group: 'Mellan dokument', values: values(field), status: c.rows.length < 2 ? 'Ej kontrollerbar' : c.internal ? 'Fel' : 'Godkänd', finding: c.internal ? fc : undefined })
    if (c.internal && !findings.some((f) => f.code === fc)) findings.push({
      id: fc, code: fc, severity: fc === 'ARTIKEL' ? 'Kritiskt fel' : 'Varning', title, what: c.rows.map((x) => `${DOC[x.d.type].sv}: ${x.d.fields[field]}`).join('. ') + '.', refs: c.rows.map((x) => ref(x.d, field, c.dev.includes(x.d))),
      consequence: cons, recommendation: `Kontrollera uppgiften med utfärdaren och rätta ${names(c.dev.length ? c.dev : [c.rows[0].d])}.`,
      fix: c.dev.map((d) => ({ type: d.type, field, value: c.rows.find((x) => !c.dev.includes(x.d))?.d.fields[field] ?? '' })), state: 'Öppen',
    })
  }
  textCheck('article', 'ARTIKEL', 'Artikelnumren stämmer inte överens', 'Dokumenten kan avse olika varor, vilket gör granskningen mot registret osäker.', false)
  textCheck('seller', 'PARTER', 'Säljare skiljer sig mellan dokumenten', 'Oklara parter kan ge frågor om tullvärde och om vem som är exportör.', true)
  textCheck('buyer', 'PARTER', 'Köpare skiljer sig mellan dokumenten', 'Oklara parter kan ge frågor om vem som är importör.', true)

  const inv = by('invoice')
  if (inv) {
    const q = parseNumber(inv.fields.quantity), u = parseNumber(inv.fields.unitPrice), t = parseNumber(inv.fields.total)
    const can = q !== null && u !== null && t !== null
    const extra = inv.reading?.extra ?? 0, ok = can && Math.abs(q * u + extra - t) <= Math.max(1, t * 0.005)
    checks.push({ key: 'sum', label: 'Antal × pris = totalbelopp', group: 'Mellan dokument', values: { invoice: inv.fields.total }, status: !can ? 'Ej kontrollerbar' : ok ? 'Godkänd' : 'Fel', finding: can && !ok ? 'BELOPP' : undefined, note: !can ? 'Flera varurader eller uppgift saknas' : undefined })
    if (can && !ok) findings.push({
      id: 'BELOPP', code: 'BELOPP', severity: 'Varning', title: 'Fakturans totalbelopp stämmer inte', what: `${num(q)} × ${u} ger ${Number.isInteger(q * u) ? num(q * u) : money(q * u)}${extra ? `, och med frakt, moms och liknande (${money(extra)}) blir det ${money(q * u + extra)}` : ''}, men fakturan anger ${inv.fields.total}.`, refs: [ref(inv, 'total', true), ref(inv, 'unitPrice', false), ref(inv, 'quantity', false)],
      consequence: 'Tullvärdet utgår från fakturan. Fel belopp kan ge fel tull och moms.', recommendation: 'Begär en rättad faktura eller en förklaring till tillägget.', fix: [{ type: 'invoice', field: 'total', value: `${money(q * u + extra)} ${inv.fields.currency ?? ''}`.trim() }], state: 'Öppen',
    })
    checks.push({ key: 'currency', label: 'Valuta angiven', group: 'Mot regler', values: { invoice: inv.fields.currency }, status: inv.fields.currency ? 'Godkänd' : 'Ej kontrollerbar' })
    checks.push({ key: 'incoterm', label: 'Leveransvillkor angivet', group: 'Mot regler', values: { invoice: inv.fields.incoterm }, status: inv.fields.incoterm ? 'Godkänd' : 'Ej kontrollerbar' })
  }
  for (const d of docs) {
    const n = parseNumber(d.fields.netWeight), g = parseNumber(d.fields.grossWeight)
    if (n !== null && g !== null) {
      checks.push({ key: `ng-${d.type}`, label: `Netto lägre än brutto, ${DOC[d.type].sv.toLowerCase()}`, group: 'Mellan dokument', values: { [d.type]: `${d.fields.netWeight} / ${d.fields.grossWeight}` }, status: n <= g ? 'Godkänd' : 'Fel', finding: n <= g ? undefined : 'BRUTTOVIKT' })
      if (n > g && !findings.some((f) => f.code === 'BRUTTOVIKT')) findings.push({
        id: 'BRUTTOVIKT', code: 'BRUTTOVIKT', severity: 'Varning', title: 'Nettovikten är högre än bruttovikten', what: `${DOC[d.type].sv} anger netto ${d.fields.netWeight} och brutto ${d.fields.grossWeight}.`, refs: [ref(d, 'netWeight', true), ref(d, 'grossWeight', true)],
        consequence: 'Viktuppgifterna är orimliga och behöver rättas före deklaration.', recommendation: 'Kontrollera vägningsunderlaget.', fix: [], state: 'Öppen',
      })
    }
  }
  // --- Mot produktregistret ---
  if (known) {
    checks.push({ key: 'known', label: 'Artikel finns i registret', group: 'Mot produktregistret', values: values('article'), registry: products.map((x) => x.sku).join(', '), status: 'Godkänd' })
    if (expectedNet) {
      const nets = docs.filter((d) => parseNumber(d.fields.netWeight) !== null)
      const off = nets.filter((d) => Math.abs(parseNumber(d.fields.netWeight)! - expectedNet) > expectedNet * 0.02)
      const f = findings.find((x) => x.code === 'NETTOVIKT')
      checks.push({ key: 'netReg', label: 'Nettovikt mot styckvikt', group: 'Mot produktregistret', values: values('netWeight'), registry: kg(expectedNet), status: !nets.length ? 'Ej kontrollerbar' : off.length ? 'Fel' : 'Godkänd', finding: off.length ? 'NETTOVIKT' : undefined })
      if (off.length && !f) findings.push({
        id: 'NETTOVIKT', code: 'NETTOVIKT', severity: 'Kritiskt fel', title: 'Nettovikten avviker från produktregistret', what: `Dokumenten anger ${off[0].fields.netWeight}. Antal gånger registrerad styckvikt ger ${kg(expectedNet)}.`, refs: off.map((d) => ref(d, 'netWeight', true)), registry: kg(expectedNet),
        consequence: 'Fel nettovikt kan ge fråga från tullmyndigheten och rättelse i efterhand.', recommendation: 'Kontrollera vägningsunderlaget eller uppdatera styckvikten i registret.', fix: off.map((d) => ({ type: d.type, field: 'netWeight', value: kg(expectedNet) })), state: 'Öppen',
      })
    }
    const coded = docs.filter((d) => d.fields.hsCode)
    const regCodes = [...new Set(products.map((x) => kn8(x.code)).filter(Boolean))].sort()
    const codeKeys = (d: DocRecord) => d.fields.hsCode!.split(',').map((x) => kn8(x)).sort()
    const bad = regCodes.length ? coded.filter((d) => codeKeys(d).some((c) => !regCodes.some((r) => r.startsWith(c)))) : []
    checks.push({ key: 'hs', label: 'Varukod mot register', group: 'Mot produktregistret', values: values('hsCode'), registry: regCodes.map(fmtCode).join(', ') || 'Saknas', status: !coded.length || !regCodes.length ? 'Ej kontrollerbar' : bad.length ? 'Varning' : 'Godkänd', finding: bad.length ? 'KLASSIFICERING' : undefined })
    if (bad.length) {
      const c = codeKeys(bad[0]).find((x) => !regCodes.some((r) => r.startsWith(x)))!
      const chair = p?.family === 'kontorsstol'
      findings.push({
        id: 'KLASSIFICERING', code: 'KLASSIFICERING', severity: 'Varning', title: 'Möjlig felklassificering av produkten',
        what: `${DOC[bad[0].type].sv} anger ${fmtCode(c)}${tariff(c) ? ` (${tariff(c)!.text.toLowerCase()})` : ''}. Registret har ${regCodes.map(fmtCode).join(', ')}.${chair ? ' Produktbladet beskriver en svängbar stol med höj- och sänkbar sits, vilket stöder registrets kod.' : ''}`,
        refs: [...bad.map((d) => ref(d, 'hsCode', true)), ...docs.filter((d) => d.type === 'spec').map((d) => ref(d, 'features', false))], registry: regCodes.map(fmtCode).join(', '),
        consequence: 'Fel varukod kan ge fel tullsats, fel statistik och missade krav. Beloppseffekten beror på koden och ursprunget.', recommendation: 'Låt en tullspecialist bekräfta koden. Be därefter leverantören använda samma kod på fakturan.',
        fix: bad.map((d) => ({ type: d.type, field: 'hsCode', value: regCodes.map(fmtCode).join(', ') })), state: 'Öppen',
      })
    }
  } else checks.push({ key: 'known', label: 'Artikel finns i registret', group: 'Mot produktregistret', values: values('article'), status: 'Ej kontrollerbar', note: 'Artikelnumret hittades inte i produktregistret' })

  // --- Mot regler ---
  if (inv) {
    const text = inv.fields.description ?? ''
    const terms = CRITICAL_TERMS[p?.family ?? ''] ?? []
    const lacks = terms.filter((t) => !t.re.test(text)).map((t) => t.label)
    const short = text.trim().split(/\s+/).filter(Boolean).length < 3
    const bad = !!text && (short || lacks.length > 0)
    checks.push({ key: 'desc', label: 'Varubeskrivning räcker för klassificering', group: 'Mot regler', values: { invoice: text }, status: !text ? 'Ej kontrollerbar' : bad ? 'Varning' : 'Godkänd', finding: bad ? 'BESKRIVNING' : undefined })
    if (bad) {
      const better = by('spec')?.fields.description ?? by('packing')?.fields.description ?? by('bl')?.fields.description ?? ''
      findings.push({
        id: 'BESKRIVNING', code: 'BESKRIVNING', severity: 'Varning', title: 'Ofullständig produktbeskrivning',
        what: `Fakturan beskriver varan som "${text}".${lacks.length ? ` Det saknas uppgift om: ${lacks.join(', ')}.` : ' Beskrivningen är för kort för att styrka varukoden.'}`,
        refs: [ref(inv, 'description', true), ...['packing', 'spec'].flatMap((t) => { const d = by(t as DocType); return d?.fields.description ? [ref(d, 'description', false)] : [] })],
        consequence: 'En allmän beskrivning räcker sällan för att kontrollera klassificeringen och kan leda till begäran om komplettering.', recommendation: 'Ange vad varan är, vad den är gjord av och hur den fungerar.',
        fix: better ? [{ type: 'invoice', field: 'description', value: better }] : [], state: 'Öppen',
      })
    }
  }
  const transport = by('bl') ?? by('cmr')
  if (inv?.fields.date && transport?.fields.date && /^\d{4}-\d\d-\d\d$/.test(inv.fields.date) && /^\d{4}-\d\d-\d\d$/.test(transport.fields.date)) {
    const ok = inv.fields.date <= transport.fields.date
    checks.push({ key: 'dates', label: 'Faktura utfärdad före lastning', group: 'Mot regler', values: { invoice: inv.fields.date, [transport.type]: transport.fields.date }, status: ok ? 'Godkänd' : 'Varning', finding: ok ? undefined : 'DATUM' })
    if (!ok) findings.push({ id: 'DATUM', code: 'DATUM', severity: 'Varning', title: 'Fakturadatum ligger efter lastning', what: `Fakturan är daterad ${inv.fields.date}, transportdokumentet ${transport.fields.date}.`, refs: [ref(inv, 'date', true), ref(transport, 'date', false)], consequence: 'Datumföljden kan ifrågasättas vid kontroll.', recommendation: 'Kontrollera om fakturan har ersatts.', fix: [], state: 'Öppen' })
  }
  for (const t of required) {
    const doc = by(t), draft = !!doc && isInstruction(doc), ok = !!doc && !draft
    checks.push({ key: `req-${t}`, label: `${DOC[t].sv} finns`, group: 'Mot regler', values: ok ? { [t]: 'Finns' } : draft ? { [t]: 'Endast underlag' } : {}, status: ok ? 'Godkänd' : 'Varning', finding: ok ? undefined : 'SAKNAT_DOKUMENT' })
    if (!ok) findings.push({ id: `SAKNAT_DOKUMENT-${t}`, code: 'SAKNAT_DOKUMENT', severity: 'Varning', title: `${DOC[t].sv} saknas`, what: draft ? `Försändelsens dokumentlista kräver ${DOC[t].sv.toLowerCase()}. Här finns bara underlaget som skapats i ClearPort, inte dokumentet som utfärdas av någon annan.` : `Försändelsens dokumentlista kräver ${DOC[t].sv.toLowerCase()}, men inget sådant dokument finns uppladdat.`, refs: [], missing: t, consequence: 'Försändelsen kan bli stående tills dokumentet finns.', recommendation: draft ? `Skicka underlaget till den som utfärdar dokumentet och ladda upp ${DOC[t].sv.toLowerCase()} när det kommer.` : `Begär ${DOC[t].sv.toLowerCase()} från leverantören.`, fix: [], state: 'Öppen' })
  }
  // --- Rad för rad ---
  // Huvudets summor räcker inte: två produkter kan slås ihop till en rad utan att någon summa ändras.
  {
    const flagged = (d: DocRecord, f: FieldKey) => findings.some((x) => x.refs.some((r) => r.docId === d.id && r.field === f && r.deviates))
    const problems: { d: DocRecord; field: FieldKey; text: string; hard: boolean }[] = []
    const add = (d: DocRecord, field: FieldKey, text: string, hard = true) => { if (!flagged(d, field)) problems.push({ d, field, text, hard }) }
    const skuOf = (v: string) => v.trim().toUpperCase()
    // Hela artikelnummer räknas, så att A-1 inte hittas inuti A-10.
    const hasSku = (text: string, sku: string) => new RegExp(`(^|[^A-Z0-9-])${skuOf(sku).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Z0-9-])`).test(text.toUpperCase())
    const want = expected ?? [], multi = want.length > 1 || products.length > 1
    // En artikel kan stå på flera rader i ett dokument utifrån, till exempel en rad per pall. Då gäller summan.
    const qtyOf = (rows: DocLine[], sku: string) => { const xs = rows.filter((l) => skuOf(l.article) === skuOf(sku)).map((l) => parseNumber(l.quantity)); return xs.some((x) => x === null) ? null : xs.reduce<number>((a, x) => a + x!, 0) }
    const checked = docs.filter((d) => LINE_FIELDS[d.type])
    for (const d of checked) {
      const cols = LINE_FIELDS[d.type]!, name = DOC[d.type].sv
      if (!d.lines?.length) {
        if (d.reading?.issues.length) d.reading.issues.forEach((x) => add(d, 'article', `${name}: ${x}`, false))
        else if (multi) add(d, 'article', `${name} redovisar inte varorna per produkt. Antal och vikt per artikel kan inte kontrolleras.`, d.source !== 'Uppladdad')
        else if (want.length === 1) {
          const q = parseNumber(d.fields.quantity)
          if (q !== null && q !== want[0].qty) add(d, 'quantity', `${name} anger ${num(q)} st av ${want[0].sku}. Försändelsen har ${num(want[0].qty)} st.`)
        }
        continue
      }
      const rows = d.lines, unsure = d.source === 'Uppladdad' && !d.reading?.confirmed
      // Det som inte kunde läsas säkert ur filen varnas alltid för, även när resten stämmer
      const unread = (text: string) => problems.push({ d, field: 'article', text, hard: false })
      d.reading?.issues.forEach((x) => unread(`${name}: ${x}`))
      const nameless = rows.some((l) => !l.article.trim())
      rows.forEach((l, i) => {
        if (!l.article.trim()) { if (!d.reading?.issues.some((x) => x.includes('saknar artikelnummer'))) unread(`${name}, rad ${i + 1}: artikelnummer saknas.`); return }
        if (!l.quantity.trim() && !d.reading?.issues.some((x) => x.startsWith(`Rad ${i + 1} (`) && x.includes('antalet'))) unread(`${name}, rad ${i + 1}: antal saknas för ${l.article}.`)
        const hits = products.some((p) => skuOf(p.sku) === skuOf(l.article)) ? [] : products.filter((p) => hasSku(l.article, p.sku))
        if (/[,;]/.test(l.article) || hits.length > 1) add(d, 'article', `${name}, rad ${i + 1}: flera artikelnummer på samma rad (${l.article}). Varje produkt ska ha en egen rad.`)
        if (rows.findIndex((x) => skuOf(x.article) === skuOf(l.article)) !== i) add(d, 'article', `${name}, rad ${i + 1}: ${l.article} står på mer än en rad.`, !unsure)
        const p = products.find((x) => skuOf(x.sku) === skuOf(l.article)), q = parseNumber(l.quantity)
        if (!p && !want.length && known && !hits.length) add(d, 'article', `${name}, rad ${i + 1}: ${l.article} finns inte i produktregistret.`, false)
        if (p) {
          if (cols.includes('hsCode') && l.hsCode && p.code && !kn8(p.code).startsWith(kn8(l.hsCode))) add(d, 'hsCode', `${name}, rad ${i + 1}: ${l.article} har varukod ${l.hsCode}. Registret har ${fmtCode(kn8(p.code))}.`, false)
          if (cols.includes('origin') && l.origin && p.origin && (countryFromText(l.origin) ?? lower(l.origin)) !== p.origin) add(d, 'origin', `${name}, rad ${i + 1}: ${l.article} har ursprung ${l.origin}. Registret har ${country(p.origin)}.`)
          const n = parseNumber(l.netWeight)
          if (rows.length > 1 && cols.includes('netWeight') && n !== null && q !== null && Math.abs(n - q * p.weight) > Math.max(0.5, q * p.weight * 0.02)) add(d, 'netWeight', `${name}, rad ${i + 1}: ${l.article} väger ${l.netWeight}. Antal gånger registrets styckvikt ger ${weight(q * p.weight)}.`)
        }
        if (cols.includes('amount')) {
          const u = parseNumber(l.unitPrice), a = parseNumber(l.amount)
          if (q !== null && u !== null && a !== null && Math.abs(q * u - a) > Math.max(1, a * 0.005)) add(d, 'total', `${name}, rad ${i + 1}: ${num(q)} × ${u} ger ${money(q * u)}, men raden anger ${l.amount}.`, false)
        }
      })
      for (const w of want) {
        const row = rows.find((l) => skuOf(l.article) === skuOf(w.sku))
        if (!row) { if (!rows.some((l) => hasSku(l.article, w.sku))) add(d, 'article', `${name} saknar rad för ${w.sku}, ${num(w.qty)} st enligt försändelsen.`, !(unsure && (nameless || d.reading?.issues.length))); continue }
        const q = qtyOf(rows, w.sku)
        if (q !== null && q !== w.qty) add(d, 'quantity', `${name} anger ${num(q)} st av ${w.sku}. Försändelsen har ${num(w.qty)} st.`)
      }
      if (want.length) for (const l of rows) if (l.article.trim() && !/[,;]/.test(l.article) && !want.some((w) => skuOf(w.sku) === skuOf(l.article))) add(d, 'article', `${name} har en rad för ${l.article}, som inte finns i försändelsen.`)
      // Radernas summor ska ge dokumentets huvuduppgifter
      const sums = totalsOf(rows), extra = d.reading?.extra ?? 0, doubt = unsure ? ' Antingen är summan fel i dokumentet eller så är en rad inte läst. Jämför med filen.' : '', eq = (a: number | null, b: number | null, tol: number) => a === null || b === null || Math.abs(a - b) <= tol
      if (!eq(parseNumber(d.fields.quantity), parseNumber(sums.quantity), 0)) add(d, 'quantity', `${name}: raderna summerar till ${sums.quantity.replace(' pcs', ' st')}, men dokumentet anger ${d.fields.quantity}.${doubt}`, !unsure)
      if (cols.includes('netWeight') && !eq(parseNumber(d.fields.netWeight), parseNumber(sums.netWeight), Math.max(0.5, (parseNumber(sums.netWeight) ?? 0) * 0.005))) add(d, 'netWeight', `${name}: radernas nettovikt är ${sums.netWeight}, men dokumentet anger ${d.fields.netWeight}.${doubt}`, !unsure)
      if (cols.includes('amount') && !eq(parseNumber(d.fields.total), (parseNumber(sums.total) ?? 0) + extra, Math.max(1, (parseNumber(sums.total) ?? 0) * 0.005))) add(d, 'total', `${name}: radbeloppen summerar till ${sums.total}${extra ? ` och övriga poster till ${money(extra)}` : ''}, men dokumentet anger ${d.fields.total}.${doubt}`, false)
    }
    // Samma artikel ska ha samma antal i alla dokument som redovisar rader
    const withRows = checked.filter((d) => d.lines?.length)
    for (const sku of uniq(withRows.flatMap((d) => d.lines!.map((l) => skuOf(l.article))))) {
      const seen = withRows.flatMap((d) => { return d.lines!.some((x) => skuOf(x.article) === sku) ? [{ d, q: qtyOf(d.lines!, sku) }] : [] })
      if (seen.length > 1 && seen.some((x) => x.q !== seen[0].q)) { const odd = seen.find((x) => x.q !== seen[0].q)!; add(odd.d, 'quantity', `${sku}: ${seen.map((x) => `${DOC[x.d.type].sv.toLowerCase()} ${x.q === null ? 'utan antal' : `${num(x.q)} st`}`).join(', ')}.`) }
    }
    const texts = uniq(problems.map((x) => x.text)), hard = problems.some((x) => x.hard)
    if (checked.length) checks.push({ key: 'lines', label: 'Varurader, en per produkt', group: known || want.length ? 'Mot produktregistret' : 'Mellan dokument', values: Object.fromEntries(checked.map((d) => [d.type, d.lines?.length ? `${d.lines.length} ${d.lines.length === 1 ? 'rad' : 'rader'}` : 'Inga rader'])), registry: want.length ? want.map((w) => `${w.sku}: ${num(w.qty)} st`).join(', ') : undefined, status: !texts.length ? (checked.some((d) => d.lines?.length) || want.length ? 'Godkänd' : 'Ej kontrollerbar') : hard ? 'Fel' : 'Varning', finding: texts.length ? 'RADER' : undefined })
    if (texts.length) {
      const seenRef = new Set<string>()
      findings.push({
        id: 'RADER', code: 'RADER', severity: hard ? 'Kritiskt fel' : 'Varning', title: hard ? (texts.length === 1 ? 'En varurad stämmer inte' : `${texts.length} fel i varuraderna`) : texts.length === 1 ? 'En uppgift i varuraderna behöver kontrolleras' : `${texts.length} uppgifter i varuraderna behöver kontrolleras`, what: texts.join(' '), ...(texts.length > 1 ? { points: texts } : {}),
        refs: problems.filter((x) => { const k = `${x.d.id}:${x.field}`; if (seenRef.has(k)) return false; seenRef.add(k); return true }).map((x) => ref(x.d, x.field, true)),
        registry: want.length ? want.map((w) => `${w.sku}: ${num(w.qty)} st`).join(', ') : undefined,
        consequence: 'Tulldeklarationen görs per varupost. Sammanslagna eller felaktiga rader ger fel antal, vikt och värde per vara, även när summorna ser rätt ut.',
        recommendation: problems.some((x) => x.d.source === 'Uppladdad') && !hard ? 'Jämför raderna med filen. Är de fel lästa rättar du dem under Rätta raderna. Är dokumentet fel begär du ett rättat från utfärdaren.' : 'Rätta raderna så att varje produkt står på en egen rad med sitt eget antal, sin vikt och sin varukod. Skapa sedan en ny version.', fix: [], state: 'Öppen',
      })
    }
  }
  const order: FindingCode[] = ['NETTOVIKT', 'KOLLIN', 'URSPRUNG', 'KLASSIFICERING', 'BESKRIVNING']
  const rank = (f: Finding) => { const i = order.indexOf(f.code); return i < 0 ? 9 : i }
  findings.sort((a, b) => (a.severity === b.severity ? rank(a) - rank(b) : a.severity === 'Kritiskt fel' ? -1 : 1))
  return { checks, findings }
}

/** Skapar en ny dokumentversion där de föreslagna rättningarna är införda. Originalet rörs aldrig. */
export function correctedVersion(docs: DocRecord[], findings: Finding[], at: string, by: string): DocRecord[] {
  const touched = new Map<DocType, Partial<Record<FieldKey, string>>>()
  for (const f of findings) for (const x of f.fix) touched.set(x.type, { ...touched.get(x.type), [x.field]: x.value })
  return activeDocs(docs).filter((d) => touched.has(d.type)).map((d) => {
    const version = Math.max(...docs.filter((x) => x.type === d.type).map((x) => x.version)) + 1
    return { ...patchDoc(d, touched.get(d.type)!), id: `${d.shipmentId}-${d.type}-v${version}`, version, state: 'Korrigerad version' as const, createdAt: at, createdBy: by, note: 'Korrigerad version mottagen från leverantören (demo)', boxes: undefined, fileKey: undefined }
  })
}
export const openFindings = (s: Shipment) => s.findings.filter((f) => f.state !== 'Åtgärdad')

/** Ett värde som förekommer för uppgiften, och var det kommer ifrån. */
export interface UnifyOption { value: string; docs: DocType[]; proposed: boolean; registry: boolean }
export interface UnifyPlan { field: FieldKey; options: UnifyOption[]; refs: FindingRef[]; suggested: string }
const same = (a: string, b?: string) => !!b && a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase()
/**
 * Underlag för en genomgående rättning: alla värden som dokumenten anger för samma uppgift.
 * Ger null när avvikelsen gäller olika slags uppgifter, eftersom ett gemensamt värde då saknar mening.
 */
export function unifyPlan(f: Finding): UnifyPlan | null {
  // Fel i enskilda varurader går inte att rätta med ett gemensamt värde för hela dokumentet
  if (f.code === 'RADER') return null
  const fields = new Set(f.refs.filter((r) => r.deviates).map((r) => r.field))
  if (fields.size !== 1) return null
  const field = [...fields][0], refs = f.refs.filter((r) => r.field === field && r.value.trim()), options: UnifyOption[] = []
  for (const r of refs) { const o = options.find((x) => x.value === r.value); if (o) { if (!o.docs.includes(r.type)) o.docs.push(r.type) } else options.push({ value: r.value, docs: [r.type], proposed: false, registry: same(r.value, f.registry) }) }
  const fix = f.fix.find((x) => x.field === field && x.value.trim())?.value
  if (fix && !options.some((o) => o.value === fix)) options.push({ value: fix, docs: [], proposed: true, registry: same(fix, f.registry) })
  if (!refs.length || options.length < 2) return null
  const suggested = fix ?? options.find((o) => o.registry)?.value ?? [...options].sort((a, b) => b.docs.length - a.docs.length)[0].value
  return { field, options, refs, suggested }
}
/** De dokument som behöver en ny version för att alla ska ange samma värde. */
export const unifyValues = (plan: UnifyPlan, value: string) => plan.refs.filter((r) => r.value !== value.trim()).map((r) => ({ type: r.type, field: plan.field, value: value.trim() }))

/* Skapa dokument: försändelsens uppgifter anges en gång och alla dokument byggs ur samma källa. */
/** En varurad som den fylls i. Antal, pris och vikt är tal som text, utan enhet. */
export interface FactLine { article: string; description: string; hsCode: string; origin: string; quantity: string; unitPrice: string; netWeight: string }
export interface Facts { fields: Partial<Record<FieldKey, string>>; lines: FactLine[] }
export const emptyLine = (): FactLine => ({ article: '', description: '', hsCode: '', origin: '', quantity: '', unitPrice: '', netWeight: '' })
/** Uppgifter som gäller hela försändelsen. Övriga uppgifter står per varurad och summeras av ClearPort. */
export const FACT_GROUPS: { title: string; fields: FieldKey[] }[] = [
  { title: 'Parter och villkor', fields: ['seller', 'buyer', 'incoterm', 'currency'] },
  { title: 'Kollin och bruttovikt', fields: ['packages', 'grossWeight'] },
  { title: 'Transport', fields: ['portLoad', 'portDischarge', 'container'] },
]
const HEAD = FACT_GROUPS.flatMap((g) => g.fields)
/** Dokument som utfärdas av någon annan skapas bara som underlag och får en egen rubrik. */
export const DRAFT_ONLY: Partial<Record<DocType, { en: string; sv: string; def: string; note: string }>> = {
  bl: { en: 'SHIPPING INSTRUCTION (DRAFT)', sv: 'Underlag till konossement', def: 'underlaget till konossementet', note: 'Draft instruction to the carrier. Not a bill of lading. The bill of lading is issued by the carrier.' },
  cmr: { en: 'TRANSPORT INSTRUCTION (DRAFT)', sv: 'Underlag till CMR-fraktsedel', def: 'underlaget till fraktsedeln', note: 'Draft instruction to the carrier. Not a consignment note. The CMR note is issued at loading.' },
  coo: { en: 'ORIGIN DETAILS (DRAFT)', sv: 'Underlag till ursprungsintyg', def: 'underlaget till ursprungsintyget', note: 'Draft details for an application. Not a certificate of origin. The certificate is issued by the competent body.' },
}
export const docTitle = (d: Pick<DocRecord, 'type' | 'source' | 'draftOnly'>) => ((d.source === 'Skapad' || d.draftOnly) && DRAFT_ONLY[d.type]) || DOC[d.type]
/** Dokument som går att skapa för en försändelse. Utan försändelse erbjuds de vanligaste. */
export const creatable = (s?: Shipment, docs: DocRecord[] = []): DocType[] => {
  const issued = new Set(activeDocs(docs).filter((d) => d.type in DRAFT_ONLY && !isInstruction(d)).map((d) => d.type))
  // Dokument som någon annan utfärdar skapas inte här. De begärs med requestFor.
  return (s ? requiredDocs(s).filter((t) => t !== 'spec') : (['invoice', 'packing'] as DocType[])).filter((t) => !issued.has(t) && !(t in DRAFT_ONLY))
}
/** Gällande dokument som skapats i ClearPort. De uppdateras alltid tillsammans. */
export const createdDocs = (docs: DocRecord[]) => activeDocs(docs).filter((d) => d.source === 'Skapad')
const raw = (v?: string) => { const n = parseNumber(v); return n === null ? '' : String(n) }
/** Förifyllda uppgifter: det som redan skapats i ClearPort, annars försändelsen och produktregistret. */
export function factsFor(docs: DocRecord[], s?: Shipment, products: Product[] = []): Facts {
  const out: Facts = { fields: {}, lines: [] }
  if (s) {
    const built = buildDocs(s, products, true)
    for (const d of built) for (const k of HEAD) if (d.fields[k]) out.fields[k] ??= d.fields[k]
    // Varje produkt får sin egen rad med registrets uppgifter. Saknas en uppgift i registret lämnas den tom.
    const inv = built.find((d) => d.type === 'invoice')?.lines ?? []
    out.lines = products.map((p, i) => ({
      article: p.sku, description: inv[i]?.description ?? p.name, hsCode: p.code ? fmtCode(kn8(p.code)) : '', origin: p.origin ? COUNTRIES[p.origin]?.en ?? '' : '',
      quantity: String(s.lines[i]?.qty ?? ''), unitPrice: raw(inv[i]?.unitPrice), netWeight: String(Math.round((s.lines[i]?.qty ?? 0) * p.weight * 10) / 10),
    }))
  }
  // Äldst först, så att den senast skapade versionen avgör.
  const made = createdDocs(docs).sort((x, y) => x.createdAt.localeCompare(y.createdAt))
  for (const d of made) for (const k of HEAD) if (k in d.fields) out.fields[k] = d.fields[k]
  const rows = made.filter((d) => d.lines?.length), full = rows.filter((d) => d.type === 'invoice').at(-1) ?? rows.at(-1)
  // Skapades bara underlag finns inga synliga rader. Då gäller raderna som sparades med det senaste underlaget.
  const kept = full ? undefined : made.filter((d) => d.facts?.length).at(-1)?.facts
  if (kept) out.lines = kept.map((l) => ({ article: l.article, description: l.description, hsCode: l.hsCode, origin: l.origin, quantity: raw(l.quantity), unitPrice: raw(l.unitPrice), netWeight: raw(l.netWeight) }))
  if (full?.lines) {
    const other = rows.filter((d) => d !== full).flatMap((d) => d.lines!)
    out.lines = full.lines.map((l) => { const o = other.find((x) => x.article === l.article); return { article: l.article, description: l.description, hsCode: l.hsCode || o?.hsCode || '', origin: l.origin, quantity: raw(l.quantity), unitPrice: raw(l.unitPrice || o?.unitPrice), netWeight: raw(l.netWeight || o?.netWeight) } })
  }
  if (!out.lines.length) out.lines = [emptyLine()]
  return out
}
export interface FactProblem { line?: number; field: string; text: string }
const LINE_SV: Record<keyof FactLine, string> = { article: 'artikelnummer', description: 'varubeskrivning', hsCode: 'varukod', origin: 'ursprungsland', quantity: 'antal', unitPrice: 'pris per enhet', netWeight: 'nettovikt' }
/** Allt som hindrar att dokumenten skapas. Tom lista betyder att uppgifterna räcker och hänger ihop. */
export function factProblems(facts: Facts, types: DocType[]): FactProblem[] {
  const out: FactProblem[] = []
  const need = new Set(types.flatMap((t) => DOC_FIELDS[t])), cols = new Set(types.flatMap((t) => LINE_FIELDS[t] ?? []))
  if (types.some((t) => !LINE_FIELDS[t])) for (const k of ['article', 'description', 'quantity', 'netWeight'] as const) cols.add(k)
  for (const k of HEAD) if (need.has(k) && !(facts.fields[k] ?? '').trim()) out.push({ field: k, text: `${FIELD[k].sv} saknas.` })
  if (!facts.lines.length) out.push({ field: 'lines', text: 'Minst en varurad behövs.' })
  facts.lines.forEach((l, i) => {
    for (const k of Object.keys(LINE_SV) as (keyof FactLine)[]) {
      if (k === 'unitPrice' ? !cols.has('unitPrice') : k === 'hsCode' ? !cols.has('hsCode') : false) continue
      const v = l[k].trim()
      if (!v) { out.push({ line: i, field: k, text: `Rad ${i + 1}: ${LINE_SV[k]} saknas.` }); continue }
      if (k === 'quantity' || k === 'unitPrice' || k === 'netWeight') {
        const n = formNumber(v)
        if (n === null || n <= 0) out.push({ line: i, field: k, text: `Rad ${i + 1}: ${LINE_SV[k]} ska vara ett tal större än noll.` })
        else if (k === 'quantity' && !Number.isInteger(n)) out.push({ line: i, field: k, text: `Rad ${i + 1}: antal ska vara ett heltal.` })
        else if (k === 'unitPrice' && n < 0.0001) out.push({ line: i, field: k, text: `Rad ${i + 1}: priset anges med högst fyra decimaler och ska vara minst 0,0001.` })
        else if (k === 'netWeight' && n < 0.01) out.push({ line: i, field: k, text: `Rad ${i + 1}: nettovikten ska vara minst 0,01 kg.` })
      }
      if (k === 'article' && /[,;]/.test(v)) out.push({ line: i, field: k, text: `Rad ${i + 1}: ett artikelnummer per rad. Lägg varje produkt på en egen rad.` })
      if (k === 'hsCode' && kn8(v).length < 6) out.push({ line: i, field: k, text: `Rad ${i + 1}: varukoden ska ha minst sex siffror.` })
    }
    if (l.article.trim() && facts.lines.findIndex((x) => x.article.trim().toUpperCase() === l.article.trim().toUpperCase()) !== i) out.push({ line: i, field: 'article', text: `Rad ${i + 1}: artikelnumret finns redan på en annan rad.` })
  })
  // Vikterna jämförs som de skrivs i dokumenten, efter avrundning. Annars kan godkända uppgifter ge dokument som inte går ihop.
  const shown = (n: number | null) => (n === null ? null : parseNumber(weight(n)))
  const net = facts.lines.reduce((a, l) => a + (shown(formNumber(l.netWeight)) ?? 0), 0), gross = formNumber(facts.fields.grossWeight), packs = formNumber(facts.fields.packages)
  if (need.has('grossWeight') && (facts.fields.grossWeight ?? '').trim() && (gross === null || gross < 0.01)) out.push({ field: 'grossWeight', text: 'Bruttovikten ska vara ett tal på minst 0,01, i kilo.' })
  else if (need.has('grossWeight') && gross !== null && shown(gross)! < Math.round(net * 100) / 100) out.push({ field: 'grossWeight', text: `Bruttovikten är lägre än radernas nettovikt, ${weight(net)}.` })
  if (need.has('packages') && (facts.fields.packages ?? '').trim() && (packs === null || packs <= 0 || !Number.isInteger(packs))) out.push({ field: 'packages', text: 'Antal kollin ska vara ett heltal större än noll.' })
  if (need.has('currency') && (facts.fields.currency ?? '').trim() && !/^[A-Za-z]{3}$/.test(facts.fields.currency!.trim())) out.push({ field: 'currency', text: 'Valutan anges med tre bokstäver, till exempel USD.' })
  return out
}
/** Raderna som de skrivs i dokumenten, med enheter och radbelopp. */
export function docLines(facts: Facts): DocLine[] {
  const cur = (facts.fields.currency ?? '').trim().toUpperCase()
  return facts.lines.map((l) => {
    // Priset avrundas till det som skrivs i dokumentet innan beloppet räknas, så att raden alltid går att räkna om.
    const q = formNumber(l.quantity) ?? 0, p = formNumber(l.unitPrice), u = p === null ? null : Math.round(p * 1e4) / 1e4, n = formNumber(l.netWeight)
    return { article: l.article.trim(), description: l.description.trim(), hsCode: l.hsCode.trim() ? fmtCode(kn8(l.hsCode)) : '', origin: l.origin.trim(), quantity: `${num(q)} pcs`, unitPrice: u === null ? '' : `${u.toFixed(Math.abs(Math.round(u * 100) - u * 100) > 1e-6 ? 4 : 2)} ${cur}`.trim(), netWeight: n === null ? '' : weight(n), amount: u === null ? '' : money(q * u) }
  })
}
const PREFIX: Partial<Record<DocType, string>> = { invoice: 'INV', packing: 'PL', bl: 'SI', cmr: 'TI', coo: 'OD' }
/** Bygger en ny version av varje valt dokument ur samma uppgifter. Värdena kan därför inte skilja sig åt. */
export function docsFromFacts(sid: string, facts: Facts, types: DocType[], existing: DocRecord[], at: string, by: string): DocRecord[] {
  const lines = docLines(facts), cur = (facts.fields.currency ?? '').trim().toUpperCase(), sums = totalsOf(lines, cur)
  const head = Object.fromEntries(HEAD.map((k) => [k, (facts.fields[k] ?? '').trim()])) as Partial<Record<FieldKey, string>>
  const packs = formNumber(head.packages), gross = formNumber(head.grossWeight), net = parseNumber(sums.netWeight) ?? 0
  // Enheter läggs till om de saknas, så att samma uppgift skrivs likadant i alla dokument.
  // Talet skrivs alltid om ur det tolkade värdet, även när enheten redan står med. Annars kan granskningen läsa ett annat tal än det som godkändes.
  if (packs !== null) head.packages = `${num(packs)} ${/[a-zåäö]/i.test(head.packages!) ? head.packages!.replace(/[^a-zåäö ]/gi, '').trim().replace(/\s+/g, ' ') : packUnit(net, packs)}`
  if (gross !== null) head.grossWeight = weight(gross)
  if (cur) head.currency = cur
  const tag = sid.replace(/[^0-9A-Za-z]/g, '').slice(-4).toUpperCase() || 'EGNA', active = activeDocs(existing)
  return types.map((type) => {
    const version = Math.max(0, ...existing.filter((d) => d.type === type).map((d) => d.version)) + 1
    // En ny version av samma dokument behåller dokumentets datum. Annars hamnar fakturan efter lastningen.
    const prev = active.find((d) => d.type === type)
    const all: Partial<Record<FieldKey, string>> = { ...head, ...sums, docNo: `${PREFIX[type] ?? type.toUpperCase()}-${tag}-${at.slice(2, 4)}-V${version}`, date: prev?.fields.date || at.slice(0, 10) }
    const cols = LINE_FIELDS[type]
    return {
      id: `${sid}-${type}-v${version}`, shipmentId: sid, type, version, state: 'Godkänt utkast', source: 'Skapad', createdAt: at, createdBy: by, note: DRAFT_ONLY[type]?.note ?? 'Draft created in ClearPort from the shipment details.',
      fields: Object.fromEntries(DOC_FIELDS[type].map((k) => [k, all[k] ?? ''])), ...(cols ? { lines: lines.map((l) => ({ ...l })) } : { facts: lines.map((l) => ({ ...l })) }),
    }
  })
}

/** Ett färdigt meddelande till den som utfärdar dokumentet. ClearPort skickar inget själv. */
export interface DocRequest { to: string; how: string; subject: string; body: string }
/** Dokument som utfärdas av någon annan och därför begärs i stället för att skapas. */
export const requestable = (t: DocType) => t in DRAFT_ONLY
/** Dokumenten som går att begära när ingen försändelse är vald, i den ordning de visas. */
export const REQUESTABLE: DocType[] = ['bl', 'cmr', 'coo']
/**
 * Uppgifterna en begäran ska bära: det som står i den gällande fakturan och packlistan, även när de kommer utifrån.
 * Försändelsen och registret fyller bara i det som dokumenten saknar. Skiljer sig dokumenten åt gäller fakturan.
 */
export function requestFacts(docs: DocRecord[], s?: Shipment, products: Product[] = []): Facts {
  const out = factsFor(docs, s, products), act = activeDocs(docs)
  const src = (['packing', 'invoice'] as DocType[]).map((t) => act.find((d) => d.type === t && d.source !== 'Skapad')).filter((d): d is DocRecord => !!d)
  for (const d of src) for (const k of HEAD) if (d.fields[k]) out.fields[k] = d.fields[k]
  // Det uppladdade dokumentet avgör där det har en uppgift. Det som dokumentet saknar behålls från den rad som redan är känd.
  const known = out.lines, keep = (v: string | undefined, old: string | undefined) => v?.trim() || old || ''
  const num = (v: string | undefined, old: string | undefined) => raw(v) || old || ''
  const rows = src.filter((d) => d.lines?.length), full = rows.at(-1)
  if (full?.lines) {
    const other = rows.filter((d) => d !== full).flatMap((d) => d.lines!)
    out.lines = full.lines.map((l) => { const o = other.find((x) => x.article === l.article), k = known.find((x) => x.article && x.article === l.article); return { article: l.article, description: keep(l.description, k?.description), hsCode: keep(l.hsCode || o?.hsCode, k?.hsCode), origin: keep(l.origin || o?.origin, k?.origin), quantity: num(l.quantity, k?.quantity), unitPrice: num(l.unitPrice || o?.unitPrice, k?.unitPrice), netWeight: num(l.netWeight || o?.netWeight, k?.netWeight) } })
  }
  else if (src.length && known.length <= 1) {
    // Dokument utan radkolumner anger varan i huvudet. Det blir en rad, men bara när det inte finns flera produkter att slå ihop.
    const v = (k: FieldKey) => src.map((d) => d.fields[k]).filter(Boolean).at(-1), k = known[0]
    if (v('description') || v('quantity') || k) out.lines = [{ article: keep(v('article'), k?.article), description: keep(v('description'), k?.description), hsCode: keep(v('hsCode'), k?.hsCode), origin: keep(v('origin'), k?.origin), quantity: num(v('quantity'), k?.quantity), unitPrice: num(v('unitPrice'), k?.unitPrice), netWeight: num(v('netWeight'), k?.netWeight) }]
  }
  return out
}
/**
 * Vem som ska få begäran beror på riktningen. Vid import är det leverantören som lämnar lastinstruktionen
 * och ansöker om ursprungsintyget, så begäran går dit. Vid export går den till transportören eller handelskammaren.
 */
export function requestFor(type: DocType, facts: Facts, s?: Shipment, invoiceNo?: string): DocRequest {
  const r = requestText(type, facts, s, invoiceNo)
  // Utan försändelse är riktningen okänd. Då pekas ingen mottagare ut, och texten säger vem det brukar vara.
  return s ? r : { ...r, to: 'Den som utfärdar dokumentet', how: `Ingen försändelse är vald, så ClearPort vet inte om det gäller import eller export. Vid import går begäran till leverantören. Vid export går den till ${type === 'coo' ? 'handelskammaren' : type === 'bl' ? 'rederiet eller speditören' : 'transportören'}. Anpassa texten efter mottagaren.` }
}
function requestText(type: DocType, facts: Facts, s?: Shipment, invoiceNo?: string): DocRequest {
  const f = facts.fields, imp = s?.direction === 'Import', ref = s?.id ?? 'our shipment'
  const goods = docLines(facts).map((l, i) => `${i + 1}. ${[l.article, l.description, l.hsCode && `HS ${l.hsCode}`, l.origin && `origin ${l.origin}`, l.quantity, l.netWeight && `net ${l.netWeight}`].filter(Boolean).join(', ')}`)
  const row = (label: string, v?: string) => (v?.trim() ? [`${label}: ${v.trim()}`] : [])
  const parties = [...row('Shipper', f.seller), ...row('Consignee', f.buyer)]
  const transport = [...row('Port of loading', f.portLoad), ...row('Port of discharge', f.portDischarge), ...row('Container', f.container), ...row('Number of packages', f.packages), ...row('Gross weight', f.grossWeight), ...row('Terms of delivery', f.incoterm)]
  const details = [...parties, ...(type === 'coo' ? [] : transport), ...row('Commercial invoice', invoiceNo), '', 'Goods:', ...goods]
  const check = 'Please make sure the document shows exactly these details, so that it agrees with the commercial invoice and the packing list.'
  if (type === 'coo') {
    if (imp) return { to: 'Leverantören', how: 'Vid import ansöker leverantören om ursprungsintyget i sitt land. Du ber om det och kontrollerar det när det kommer.', subject: `Certificate of origin for ${ref}`, body: ['Hello,', '', `Please apply for a certificate of origin for ${ref} and send us a copy as soon as it is issued.`, check, '', ...details, '', 'Kind regards'].join('\n') }
    return { to: 'Handelskammaren', how: 'Ansökan görs normalt i handelskammarens digitala tjänst, med fakturan som bilaga. Texten nedan innehåller uppgifterna som brukar behövas.', subject: `Ansökan om ursprungsintyg, ${ref}`, body: ['Hej,', '', `Vi ansöker om ursprungsintyg för ${s?.id ?? 'vår försändelse'}. Handelsfakturan bifogas.`, '', ...details, '', 'Vänliga hälsningar'].join('\n') }
  }
  const doc = type === 'bl' ? 'bill of lading' : 'CMR consignment note'
  if (imp) return { to: 'Leverantören', how: `Vid import lämnar leverantören eller dennes speditör instruktionen till transportören. Be om ett utkast och kontrollera det innan ${DOC[type].def} utfärdas.`, subject: `Draft ${doc} for ${ref}`, body: ['Hello,', '', `Please send us the draft ${doc} for ${ref} before it is issued, so that we can check it.`, check, '', ...details, '', 'Kind regards'].join('\n') }
  return { to: type === 'bl' ? 'Rederiet eller speditören' : 'Transportören', how: type === 'bl' ? 'Lastinstruktionen lämnas oftast i rederiets portal eller via speditören, före deras stopptid. Texten nedan innehåller uppgifterna.' : 'Fraktsedeln upprättas vid lastning. Skicka uppgifterna i förväg så att den stämmer.', subject: `${type === 'bl' ? 'Shipping instruction' : 'Transport instruction'} for ${ref}`, body: ['Hello,', '', `Please issue the ${doc} for ${ref} according to the details below and send us a draft to check.`, check, '', ...details, '', 'Kind regards'].join('\n') }
}
