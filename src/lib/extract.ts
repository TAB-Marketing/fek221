import { COUNTRIES } from '@/data/nomenclature'
import { DOC_FIELDS } from '@/engine/documents'
import type { Box, DocType, FieldKey } from '@/data/types'

interface Item { str: string; x: number; y: number; w: number; h: number; page: number }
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

export async function readPdf(data: ArrayBuffer): Promise<{ text: string; lines: Line[] }> {
  const { getDocument } = await pdfjs()
  const doc = await getDocument({ data: data.slice(0), verbosity: 0 }).promise
  const lines: Line[] = []
  for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
    const page = await doc.getPage(n)
    const [, , pw, ph] = page.view
    const items: Item[] = []
    for (const it of (await page.getTextContent()).items) {
      if (!('str' in it) || !it.str.trim()) continue
      const h = Math.hypot(it.transform[2], it.transform[3]) || it.height
      items.push({ str: it.str, x: it.transform[4] / pw, y: 1 - (it.transform[5] + h * 0.8) / ph, w: it.width / pw, h: (h * 1.05) / ph, page: n })
    }
    items.sort((a, b) => (Math.abs(a.y - b.y) < 0.004 ? a.x - b.x : a.y - b.y))
    let cur: Item[] = []
    const flush = () => { if (cur.length) lines.push({ text: cur.map((x) => x.str.trim()).join(' '), items: cur, page: n }); cur = [] }
    for (const it of items) { if (cur.length && Math.abs(it.y - cur[0].y) > 0.006) flush(); cur.push(it) }
    flush()
  }
  await doc.loadingTask.destroy()
  return { text: lines.map((l) => l.text).join('\n'), lines }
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
export async function extractDocument(file: File): Promise<{ type: DocType; fields: Partial<Record<FieldKey, string>>; boxes: Partial<Record<FieldKey, Box>>; text: string; draft: boolean }> {
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  const plain = /\.(txt|csv)$/i.test(file.name) || file.type.startsWith('text/')
  const read = pdf ? await readPdf(await file.arrayBuffer()) : { text: plain ? await file.text() : '', lines: [] as Line[] }
  const type = detectType(read.text, file.name) ?? 'invoice'
  const fields = extractFields(read.text, type)
  const boxes: Partial<Record<FieldKey, Box>> = {}
  for (const [k, v] of Object.entries(fields)) { const b = locate(read.lines, v!); if (b) boxes[k as FieldKey] = b }
  return { type, fields, boxes, text: read.text, draft: isDraftInstruction(read.text) }
}
