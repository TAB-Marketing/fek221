import { COUNTRIES } from '@/data/nomenclature'
import { DOC, DOC_FIELDS, LINE_FIELDS, totalsOf } from '@/engine/documents'
import { parseNumber } from './format'
import { columnKind, plain, readNumber, readRows, type Item } from './tableRows'
import type { Box, DocLine, DocType, FieldKey, LineReading } from '@/data/types'

interface Line { text: string; items: Item[]; page: number }

const TYPE_RULES: [DocType, RegExp][] = [
  ['packing', /packing list|packlista|packsedel/i], ['bl', /bill of lading|konossement|sea waybill/i], ['coo', /certificate of origin|ursprungsintyg|ursprungscertifikat/i], ['cmr', /\bcmr\b|consignment note|fraktsedel/i],
  ['export', /export declaration|exportdeklaration/i], ['import', /import declaration|importdeklaration/i], ['permit', /licen[cs]e|tillstånd|permit/i], ['spec', /data ?sheet|produktblad|specification|datablad/i], ['cert', /certificate|certifikat/i], ['invoice', /invoice|faktura/i],
]
/** Ett underlag som skapats i ClearPort känns igen på rubriken, även när filen laddas upp igen. */
export const isDraftInstruction = (text: string) => /\b(?:SHIPPING INSTRUCTION|TRANSPORT INSTRUCTION|ORIGIN DETAILS)\s*\(DRAFT\)/i.test(text.split('\n').slice(0, 6).join('\n'))
/** Rubriken (första raderna) väger tyngst, därefter filnamnet och sist brödtexten. */
export function detectType(text: string, fileName = ''): DocType | null {
  const head = text.split('\n').slice(0, 6).join('\n')
  for (const src of [head, fileName.replace(/[_-]/g, ' '), text]) for (const [t, re] of TYPE_RULES) if (re.test(src)) return t
  return null
}
/** Dokumenttypen när den står som rubrik, inte bara nämns i löptext. */
export const detectHeading = (text: string): DocType | null => { for (const l of text.split('\n')) if (l.trim().length < 60) for (const [t, re] of TYPE_RULES) if ((t === 'invoice' || t === 'packing' || t === 'bl' || t === 'coo' || t === 'cmr') && re.test(l) && !/\d|:/.test(l)) return t; return null }
const V = '\\s*(?:no\\.?|nr\\.?)?\\s*[:#]?\\s*'
const RULES: Partial<Record<FieldKey, RegExp[]>> = {
  docNo: [new RegExp(`(?:document no|invoice no|invoice number|fakturanummer|fakturanr|packing list no|b/l no|dokumentnummer)${V}([A-Z0-9][A-Z0-9/-]{3,})`, 'i')],
  date: [/(?:date|datum|fakturadatum)\s*[:]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4})/i],
  seller: [/(?:^|\n)\s*(?:seller|shipper|exporter|säljare|avsändare|consignor)\s*[:]\s*(.+)/i],
  buyer: [/(?:^|\n)\s*(?:buyer|consignee|importer|köpare|mottagare|bill to)\s*[:]\s*(.+)/i],
  article: [/(?:article no|art\.? ?nr|artikelnummer|item no|part no|sku)\.?\s*[:]?\s*([A-Z0-9][A-Z0-9 ,/-]{2,}[A-Z0-9])/i],
  description: [/(?:description of goods|description|varubeskrivning|benämning|goods)\s*[:]\s*(.+)/i],
  quantity: [/(?:quantity|total qty|qty|antal(?: produkter)?|kvantitet)\s*[:]?\s*([\d][\d\s.,]*\s*(?:pcs|pieces|st|units|enheter)?)/i],
  netWeight: [/(?:net\s*(?:weight|wt)\.?|nettovikt|n\.w\.)\s*[:]?\s*([\d][\d\s.,]*\s*kgs?)/i],
  grossWeight: [/(?:gross\s*(?:weight|wt)\.?|bruttovikt|g\.w\.)\s*[:]?\s*([\d][\d\s.,]*\s*kgs?)/i],
  packages: [/(?:number of packages|no\.? of packages|packages|antal kollin|antal kolli|kolli|cartons)\s*[:]?\s*(\d[\d\s]*\s*(?:pallets|cartons|ctns|packages|pallar|kartonger|kolli)?)/i],
  origin: [/(?:country of origin|origin|ursprungsland|ursprung|made in)\s*[:]?\s*([A-Za-zÅÄÖåäö. ]{2,30})/i],
  hsCode: [/(?:hs[ -]?code|h\.s\. code|hts|commodity code|tariff code|varukod|statistiskt nummer|taric|cn code)\s*(?:no\.?)?\s*[:]?\s*(\d{4}[ .]?\d{2}(?:[ .]?\d{2}){0,2})/i],
  unitPrice: [/(?:unit price|á-?pris|pris per enhet|styckpris)\s*[:]?\s*([\d][\d\s.,]*\s*(?:USD|EUR|SEK|GBP|CNY)?)/i],
  total: [/(?:total amount|grand total|invoice total|totalbelopp|att betala|summa)\s*[:]?\s*([\d][\d\s.,]*\s*(?:USD|EUR|SEK|GBP|CNY)?)/i],
  currency: [/(?:currency|valuta)\s*[:]?\s*([A-Z]{3})/i, /\b(USD|EUR|SEK|GBP|CNY)\b/],
  incoterm: [/(?:terms of delivery|delivery terms|incoterms?(?: 2020)?|leveransvillkor)\s*[:]?\s*((?:EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b[^\n]*)/i, /\b((?:EXW|FCA|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\s+[A-ZÅÄÖ][a-zåäö]+)/],
  portLoad: [/(?:port of loading|place of loading|lastningsplats|lastningshamn)\s*[:]\s*(.+)/i], portDischarge: [/(?:port of discharge|place of delivery|lossningsplats|lossningshamn)\s*[:]\s*(.+)/i],
  container: [/(?:container no|containernummer|container)\.?\s*[:]\s*(.+)/i], material: [/(?:material)\s*[:]\s*(.+)/i], features: [/(?:features|function|funktion|egenskaper)\s*[:]\s*(.+)/i],
}
/** Läser fält ur text med etiketter på svenska eller engelska. Saknas ett fält lämnas det tomt. */
export function extractFields(text: string, type: DocType): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {}
  for (const k of DOC_FIELDS[type]) {
    for (const re of RULES[k] ?? []) {
      const m = text.match(re)
      if (m?.[1]?.trim()) { out[k] = m[1].trim().replace(/\s+/g, ' ').slice(0, 220); break }
    }
    if (k === 'origin' && out.origin) {
      const o = out.origin.toLowerCase()
      const hit = Object.values(COUNTRIES).find((c) => o.startsWith(c.en.toLowerCase()) || o.startsWith(c.name.toLowerCase()))
      if (hit) out.origin = hit.en
    }
  }
  return out
}

let lib: Promise<typeof import('pdfjs-dist')> | null = null
/** PDF.js körs i huvudtråden. Webbläsare blockerar modularbetare när appen öppnas direkt från en fil. */
export const pdfjs = () => (lib ??= (async () => {
  const [m, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs')])
  ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
  return m
})())

const MAX_PAGES = 30
export async function readPdf(data: ArrayBuffer): Promise<{ text: string; lines: Line[]; pages: number }> {
  const { getDocument } = await pdfjs()
  const doc = await getDocument({ data: data.slice(0), verbosity: 0 }).promise
  const lines: Line[] = []
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
    const page = await doc.getPage(n)
    // Vyn tar hänsyn till sidans rotation och beskärning, precis som när sidan ritas
    const { width: pw, height: ph, transform: v } = page.getViewport({ scale: 1 })
    const items: Item[] = []
    for (const it of (await page.getTextContent()).items) {
      if (!('str' in it) || !it.str.trim()) continue
      const t = it.transform, h = Math.hypot(t[2], t[3]) || it.height
      const x = v[0] * t[4] + v[2] * t[5] + v[4], y = v[1] * t[4] + v[3] * t[5] + v[5]
      const across = v[0] * t[0] + v[2] * t[1], down = v[1] * t[0] + v[3] * t[1]
      items.push({ str: it.str, x: x / pw, y: (y - h * 0.8) / ph, w: it.width / pw, h: (h * 1.05) / ph, page: n, em: h / pw, ...(Math.abs(down) > Math.abs(across) * 0.1 || across < 0 ? { turned: true } : {}) })
    }
    items.sort((a, b) => (Math.abs(a.y - b.y) < 0.004 ? a.x - b.x : a.y - b.y))
    let cur: Item[] = []
    const flush = () => { if (cur.length) lines.push({ text: cur.map((x) => x.str.trim()).join(' '), items: cur, page: n }); cur = [] }
    for (const it of items) { if (cur.length && Math.abs(it.y - cur[0].y) > 0.006) flush(); cur.push(it) }
    flush()
  }
  const count = doc.numPages
  await doc.loadingTask.destroy()
  return { text: lines.map((l) => l.text).join('\n'), lines, pages: count }
}
function locate(lines: Line[], value: string): Box | undefined {
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()
  const v = norm(value).slice(0, 40)
  for (const l of lines) for (const it of l.items) if (norm(it.str).includes(v)) return { page: l.page, x: it.x, y: it.y, w: it.w, h: it.h }
  for (const l of lines) if (norm(l.text).includes(v)) {
    const xs = l.items.filter((i) => v.includes(norm(i.str)) || norm(i.str).includes(v))
    const use = xs.length ? xs : l.items
    const x = Math.min(...use.map((i) => i.x)), r = Math.max(...use.map((i) => i.x + i.w))
    return { page: l.page, x, y: Math.min(...use.map((i) => i.y)), w: r - x, h: Math.max(...use.map((i) => i.h)) }
  }
}
/** En rad som bara består av kolumnrubriker. Den får inte läsas som "Article No: Description". */
const isHeading = (l: Line) => new Set(l.items.map((i) => columnKind(i.str)).filter((k) => k && k !== 'other')).size >= 3

export interface Extracted { type: DocType; fields: Partial<Record<FieldKey, string>>; boxes: Partial<Record<FieldKey, Box>>; text: string; draft: boolean; lines?: DocLine[]; reading?: LineReading }
/** Tolkar textrader med lägen till fält och varurader. Skild från filläsningen så att den kan testas för sig. */
export function interpret(read: { text: string; lines: Line[]; pages?: number }, fileName: string): Extracted {
  const type = (read.lines.length ? detectHeading(read.lines.filter((l) => l.page === read.lines[0].page).slice(0, 4).map((l) => l.text).join('\n')) : null) ?? detectType(read.text, fileName) ?? 'invoice', draft = isDraftInstruction(read.text), cols = LINE_FIELDS[type]
  const boxes: Partial<Record<FieldKey, Box>> = {}
  if (!read.lines.length || !cols) {
    const fields = extractFields(read.text, type)
    for (const [k, v] of Object.entries(fields)) { const b = locate(read.lines, v!); if (b) boxes[k as FieldKey] = b }
    // Text utan lägen, till exempel en csv-fil, kan inte delas upp i kolumner
    const single = fields.article && !/[,;]/.test(fields.article) && fields.quantity
    return { type, fields, boxes, text: read.text, draft, ...(cols && read.text.trim() && !single ? { reading: { issues: ['Inga varurader kunde läsas ur filen.'] } } : {}) }
  }
  const t = readRows(read.lines.flatMap((l) => l.items), (s) => { const k = detectHeading(s); return k ? DOC[k].sv : null })
  // Fälten läses ur texten utanför tabellen, så att rubriker och rader inte tas för huvuduppgifter
  const rest = read.lines.filter((l) => !isHeading(l)).map((l) => ({ ...l, items: l.items.filter((i) => !t.used.has(i)) })).filter((l) => l.items.length)
  const fields = extractFields(rest.map((l) => (l.items.map((i) => i.str.trim()).join(' '))).join('\n'), type)
  for (const [k, v] of Object.entries(fields)) { const b = locate(rest, v!); if (b) boxes[k as FieldKey] = b }
  for (const k of ['quantity', 'netWeight', 'grossWeight', 'unitPrice', 'total'] as const) {
    const n = t.decimal && fields[k] ? readNumber(fields[k]!, t.decimal) : null
    if (n !== null && n !== parseNumber(fields[k])) fields[k] = `${plain(n)} ${fields[k]!.match(/[A-Za-z]+\s*$/)?.[0] ?? ''}`.trim()
  }
  // Valutan står ofta bara i en kolumnrubrik
  if (DOC_FIELDS[type].includes('currency') && !fields.currency) { const c = read.text.match(/\b(USD|EUR|SEK|GBP|CNY)\b/)?.[1]; if (c) fields.currency = c }
  const issues = [...t.issues]
  if ((read.pages ?? 0) > MAX_PAGES) issues.push(`Filen har ${read.pages} sidor. Bara de första ${MAX_PAGES} är lästa.`)
  if (!t.lines.length) {
    const single = fields.article && !/[,;]/.test(fields.article) && fields.quantity
    if (!single && !issues.length) issues.push('Inga varurader kunde läsas ur dokumentet.')
    return { type, fields, boxes, text: read.text, draft, ...(issues.length ? { reading: { issues } } : {}) }
  }
  const sums = totalsOf(t.lines, fields.currency ?? '', t.extra)
  for (const k of ['article', 'description', 'hsCode', 'origin', 'unitPrice'] as const) if (DOC_FIELDS[type].includes(k) && sums[k]) { fields[k] = sums[k]; delete boxes[k]; if (t.boxes[k]) boxes[k] = t.boxes[k] }
  // Summor som dokumentet anger går före. Saknas de räknas de ur raderna, och då finns inget att stämma av mot.
  const derived: FieldKey[] = []
  const put = (k: 'quantity' | 'netWeight' | 'total', stated: string | undefined, line: 'quantity' | 'netWeight' | 'amount', unit: string) => {
    if (!DOC_FIELDS[type].includes(k)) return false
    if (stated) { fields[k] = /[a-z]/i.test(stated) ? stated : `${stated} ${unit}`.trim(); delete boxes[k]; return true }
    if (fields[k]) return true
    if (t.lines.some((l) => l[line])) { fields[k] = sums[k]; derived.push(k); if (t.boxes[line]) boxes[k] = t.boxes[line] }
    return false
  }
  const checks = [put('quantity', t.stated.quantity, 'quantity', 'pcs') && t.lines.some((l) => l.quantity), put('netWeight', t.stated.netWeight, 'netWeight', 'kg') && t.lines.some((l) => l.netWeight), put('total', t.stated.amount, 'amount', fields.currency ?? '') && t.lines.some((l) => l.amount)]
  if (t.stated.grossWeight && DOC_FIELDS[type].includes('grossWeight')) fields.grossWeight ??= /kg/i.test(t.stated.grossWeight) ? t.stated.grossWeight : `${t.stated.grossWeight} kg`
  if (t.stated.packages && DOC_FIELDS[type].includes('packages')) fields.packages ??= t.stated.packages
  if (!checks.some(Boolean)) issues.push('Dokumentet anger ingen summa att stämma av raderna mot. Kontrollera att ingen rad saknas.')
  return { type, fields, boxes, text: read.text, draft, lines: t.lines, reading: { issues, ...(t.extra ? { extra: t.extra } : {}), ...(derived.length ? { derived } : {}) } }
}
export async function extractDocument(file: File): Promise<Extracted> {
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  const plainText = /\.(txt|csv)$/i.test(file.name) || file.type.startsWith('text/')
  return interpret(pdf ? await readPdf(await file.arrayBuffer()) : { text: plainText ? await file.text() : '', lines: [] }, file.name)
}
