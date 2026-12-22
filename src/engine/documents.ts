import { addDays, DEMO_TODAY } from '@/lib/date'
import { code as fmtCode, num, parseNumber } from '@/lib/format'
import { COUNTRIES, country, countryFromText, isEu, kn8, tariff } from '@/data/nomenclature'
import { party } from '@/data/parties'
import { FAMILY } from '@/data/products'
import type { Check, DocRecord, DocType, FieldKey, Finding, FindingCode, FindingRef, Product, Shipment } from '@/data/types'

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
  const make = (type: DocType, no: string, dt: string, patch: Partial<Record<FieldKey, string>> = {}): DocRecord => {
    const all: Partial<Record<FieldKey, string>> = { ...common, docNo: no, date: dt, ...patch }
    return {
      id: `${s.id}-${type}-v1`, shipmentId: s.id, type, version: 1, state: 'Original', source: 'Demo', createdAt: `${dt}T09:00:00`, createdBy: seller.name,
      fields: Object.fromEntries(DOC_FIELDS[type].map((k) => [k, all[k] ?? ''])),
    }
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
export function activeDocs(docs: DocRecord[]): DocRecord[] {
  const out = new Map<string, DocRecord>()
  for (const d of docs) {
    if (d.state === 'Utkast') continue
    const prev = out.get(d.type)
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

export interface ReviewInput { docs: DocRecord[]; products: Product[]; required: DocType[]; expectedNet?: number }

/**
 * Jämförelsemotorn. Läser bara fältvärdena i dokumenten och registret, aldrig några förbestämda fel.
 * Samma motor används för demoscenariot, övriga försändelser och egna uppladdade filer.
 */
export function reviewDocuments({ docs, products, required, expectedNet }: ReviewInput): { checks: Check[]; findings: Finding[] } {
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
    const ok = can && Math.abs(q * u - t) <= Math.max(1, t * 0.005)
    checks.push({ key: 'sum', label: 'Antal × pris = totalbelopp', group: 'Mellan dokument', values: { invoice: inv.fields.total }, status: !can ? 'Ej kontrollerbar' : ok ? 'Godkänd' : 'Fel', finding: can && !ok ? 'BELOPP' : undefined, note: !can ? 'Flera varurader eller uppgift saknas' : undefined })
    if (can && !ok) findings.push({
      id: 'BELOPP', code: 'BELOPP', severity: 'Varning', title: 'Fakturans totalbelopp stämmer inte', what: `${num(q)} × ${u} ger ${num(q * u)}, men fakturan anger ${inv.fields.total}.`, refs: [ref(inv, 'total', true), ref(inv, 'unitPrice', false), ref(inv, 'quantity', false)],
      consequence: 'Tullvärdet utgår från fakturan. Fel belopp kan ge fel tull och moms.', recommendation: 'Begär en rättad faktura eller en förklaring till tillägget.', fix: [{ type: 'invoice', field: 'total', value: `${num(q * u)}.00 ${inv.fields.currency ?? ''}`.trim() }], state: 'Öppen',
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
    const ok = !!by(t)
    checks.push({ key: `req-${t}`, label: `${DOC[t].sv} finns`, group: 'Mot regler', values: ok ? { [t]: 'Finns' } : {}, status: ok ? 'Godkänd' : 'Varning', finding: ok ? undefined : 'SAKNAT_DOKUMENT' })
    if (!ok) findings.push({ id: `SAKNAT_DOKUMENT-${t}`, code: 'SAKNAT_DOKUMENT', severity: 'Varning', title: `${DOC[t].sv} saknas`, what: `Försändelsens dokumentlista kräver ${DOC[t].sv.toLowerCase()}, men inget sådant dokument finns uppladdat.`, refs: [], missing: t, consequence: 'Försändelsen kan bli stående tills dokumentet finns.', recommendation: `Begär ${DOC[t].sv.toLowerCase()} från leverantören.`, fix: [], state: 'Öppen' })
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
    return { ...d, id: `${d.shipmentId}-${d.type}-v${version}`, version, state: 'Korrigerad version' as const, fields: { ...d.fields, ...touched.get(d.type) }, createdAt: at, createdBy: by, note: 'Korrigerad version mottagen från leverantören (demo)', boxes: undefined, fileKey: undefined }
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
export type Facts = Partial<Record<FieldKey, string>>
/** Uppgifterna i den ordning de fylls i. Dokumentnummer och datum sätts av ClearPort. */
export const FACT_GROUPS: { title: string; fields: FieldKey[] }[] = [
  { title: 'Parter och villkor', fields: ['seller', 'buyer', 'incoterm'] },
  { title: 'Varan', fields: ['article', 'description', 'hsCode', 'origin', 'material', 'features'] },
  { title: 'Mängd och vikt', fields: ['quantity', 'packages', 'netWeight', 'grossWeight'] },
  { title: 'Belopp', fields: ['unitPrice', 'total', 'currency'] },
  { title: 'Transport', fields: ['portLoad', 'portDischarge', 'container'] },
]
/** Dokument som utfärdas av någon annan skapas bara som underlag och får en egen rubrik. */
export const DRAFT_ONLY: Partial<Record<DocType, { en: string; sv: string; note: string }>> = {
  bl: { en: 'SHIPPING INSTRUCTION (DRAFT)', sv: 'Underlag till konossement', note: 'Underlag till transportören. Konossementet utfärdas av rederiet och är inte utfärdat här.' },
  cmr: { en: 'TRANSPORT INSTRUCTION (DRAFT)', sv: 'Underlag till CMR-fraktsedel', note: 'Underlag till transportören. Fraktsedeln utfärdas vid lastning och är inte utfärdad här.' },
  coo: { en: 'ORIGIN DETAILS (DRAFT)', sv: 'Underlag till ursprungsintyg', note: 'Underlag för ansökan. Ursprungsintyget utfärdas av behörig instans och är inte utfärdat här.' },
}
export const docTitle = (d: Pick<DocRecord, 'type' | 'source'>) => (d.source === 'Skapad' && DRAFT_ONLY[d.type]) || DOC[d.type]
/** Dokument som går att skapa för en försändelse. Utan försändelse erbjuds de vanligaste. */
export const creatable = (s?: Shipment): DocType[] => (s ? requiredDocs(s).filter((t) => t !== 'spec') : ['invoice', 'packing', 'bl'])
/** Gällande dokument som skapats i ClearPort. De uppdateras alltid tillsammans. */
export const createdDocs = (docs: DocRecord[]) => activeDocs(docs).filter((d) => d.source === 'Skapad')
/** Förifyllda uppgifter: det som redan skapats i ClearPort, annars försändelsen och produktregistret. */
export function factsFor(docs: DocRecord[], s?: Shipment, products: Product[] = []): Facts {
  const out: Facts = {}
  if (s) for (const d of buildDocs(s, products, true)) for (const [k, v] of Object.entries(d.fields)) if (v && k !== 'docNo' && k !== 'date') out[k as FieldKey] ??= v
  // Äldst först, så att den senast skapade versionen avgör om värdena skulle skilja sig.
  for (const d of createdDocs(docs).sort((x, y) => x.createdAt.localeCompare(y.createdAt))) for (const [k, v] of Object.entries(d.fields)) if (k !== 'docNo' && k !== 'date') out[k as FieldKey] = v
  return out
}
/** Fält som behövs för de valda dokumenten och som saknar värde. */
export const missingFacts = (facts: Facts, types: DocType[]) => [...new Set(types.flatMap((t) => DOC_FIELDS[t]))].filter((k) => k !== 'docNo' && k !== 'date' && !(facts[k] ?? '').trim())
const PREFIX: Partial<Record<DocType, string>> = { invoice: 'INV', packing: 'PL', bl: 'SI', cmr: 'TI', coo: 'OD' }
/** Bygger en ny version av varje valt dokument ur samma uppgifter. Värdena kan därför inte skilja sig åt. */
export function docsFromFacts(sid: string, facts: Facts, types: DocType[], existing: DocRecord[], at: string, by: string): DocRecord[] {
  const clean = Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, (v ?? '').trim()])) as Facts
  const tag = sid.replace(/[^0-9A-Za-z]/g, '').slice(-4).toUpperCase() || 'EGNA'
  return types.map((type) => {
    const version = Math.max(0, ...existing.filter((d) => d.type === type).map((d) => d.version)) + 1
    const all: Facts = { ...clean, docNo: `${PREFIX[type] ?? type.toUpperCase()}-${tag}-${at.slice(2, 4)}-V${version}`, date: at.slice(0, 10) }
    return { id: `${sid}-${type}-v${version}`, shipmentId: sid, type, version, state: 'Godkänt utkast', source: 'Skapad', createdAt: at, createdBy: by, note: DRAFT_ONLY[type]?.note ?? 'Skapad i ClearPort ur försändelsens uppgifter.', fields: Object.fromEntries(DOC_FIELDS[type].map((k) => [k, all[k] ?? ''])) }
  })
}
