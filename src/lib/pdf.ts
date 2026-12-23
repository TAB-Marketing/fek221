import type { jsPDF } from 'jspdf'
import type { Classification } from '@/engine/classify'
import { DOC_FIELDS, docTitle, FIELD, LINE_FIELDS, LINE_LABEL, shownLines } from '@/engine/documents'
import type { DocRecord } from '@/data/types'
import { RULE_VERSION } from '@/data/nomenclature'
import { DEMO_TODAY } from './date'
import { code, date, duty } from './format'
import { rateLabel } from './rate'

const load = async () => new (await import('jspdf')).jsPDF({ unit: 'mm', format: 'a4' })
// Standardfonterna i PDF klarar Latin-1. Hårda mellanslag och typografiska tecken byts ut.
const t = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[–−]/g, '-').replace(/[“”]/g, '"').replace(/≈/g, 'ca').replace(/[ńł]/g, (c) => (c === 'ń' ? 'n' : 'l'))
const NAVY = [11, 31, 63] as const
const foot = (d: jsPDF, text: string) => { d.setFontSize(7.5).setTextColor(110).text(t(text), 18, 287); d.setTextColor(0) }

/** Exempeldokument som riktig, textbaserad PDF. Kan laddas upp igen och läses då av samma textutvinning som egna filer. */
export async function documentPdf(doc: DocRecord): Promise<Blob> {
  const d = await load(), f = doc.fields
  d.setFillColor(...NAVY).rect(0, 0, 210, 3, 'F')
  d.setFont('helvetica', 'bold').setFontSize(17).text(docTitle(doc).en, 18, 22)
  d.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(110).text(t('Fictitious document for demonstration purposes only'), 18, 27.5).setTextColor(0)
  let y = 38
  for (const k of DOC_FIELDS[doc.type]) {
    if (!f[k]) continue
    const lines = d.setFont('helvetica', 'normal').setFontSize(9.5).splitTextToSize(t(f[k]!), 118) as string[]
    // Långa uppgifter får inte hamna utanför sidan
    if (y + 5 * lines.length > 280) { d.addPage(); y = 20 }
    d.setFont('helvetica', 'bold').text(`${FIELD[k].en}:`, 18, y)
    d.setFont('helvetica', 'normal').text(lines, 72, y)
    y += 5 * lines.length + 3.5
    d.setDrawColor(228).line(18, y - 4.6, 192, y - 4.6)
  }
  // Varurader, en per produkt, så att antal och vikt per artikel står kvar i den nedladdade filen
  const cols = LINE_FIELDS[doc.type]
  const shown = shownLines(doc)
  if (cols && shown) {
    // En riktig tabell, så att filen går att läsa rad för rad när den laddas upp igen
    const share = { article: 25, description: 50, hsCode: 20, origin: 22, quantity: 20, unitPrice: 24, netWeight: 22, amount: 22 }
    const all = cols.reduce((a, k) => a + share[k], 0), width = (k: keyof typeof share) => (share[k] / all) * 166
    const right = (k: string) => k === 'quantity' || k === 'unitPrice' || k === 'netWeight' || k === 'amount'
    const row = (cells: string[][], bold: boolean) => {
      d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(8)
      let x = 26
      cols.forEach((k, i) => { d.text(cells[i], right(k) ? x + width(k) - 2 : x, y, right(k) ? { align: 'right' } : {}); x += width(k) })
      y += 3.8 * Math.max(...cells.map((c) => c.length)) + 1.8
      d.setDrawColor(228).line(18, y - 4, 192, y - 4)
    }
    const wrap = (s: string, k: keyof typeof share) => d.splitTextToSize(t(s), width(k) - 3) as string[]
    const head = () => { d.setFont('helvetica', 'bold').setFontSize(8).text('#', 18, y); row(cols.map((k) => wrap(LINE_LABEL[k], k)), true) }
    if (y + 24 > 280) { d.addPage(); y = 20 }
    d.setFont('helvetica', 'bold').setFontSize(9.5).text('Line items', 18, (y += 3)); y += 6
    head()
    shown.forEach((l, i) => {
      d.setFont('helvetica', 'normal').setFontSize(8)
      const cells = cols.map((k) => wrap(l[k] || '-', k))
      if (y + 3.8 * Math.max(...cells.map((c) => c.length)) > 280) { d.addPage(); y = 20; head() }
      d.setFont('helvetica', 'normal').setFontSize(8).text(String(i + 1), 18, y); row(cells, false)
    })
  }
  if (doc.source === 'Skapad' && doc.note) d.setFont('helvetica', 'italic').setFontSize(8.5).text(d.splitTextToSize(t(doc.note), 174) as string[], 18, y + 10 > 278 ? (d.addPage(), 20) : y + 10)
  foot(d, `ClearPort demo. Fictitious parties and goods. Version ${doc.version}.`)
  return d.output('blob')
}
async function toPng(src: string): Promise<string | null> {
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas')
    const k = Math.min(1, 420 / Math.max(img.width, img.height))
    c.width = img.width * k; c.height = img.height * k
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85)
  } catch { return null }
}
export async function classificationPdf(x: { name: string; image?: string; origin: string; from: string; to: string; direction: string; result: Classification; override?: { code: string; reason: string }; answers: [string, string][]; docs: string[]; restrictions: string[]; approved?: string }): Promise<Blob> {
  const d = await load(), r = x.result
  let y = 20
  const room = (n: number) => { if (y + n > 278) { foot(d, note); d.addPage(); y = 20 } }
  const note = `Beslutsstöd, inte ett myndighetsbeslut. ${RULE_VERSION}. Skapad ${date(DEMO_TODAY)} i demoläge.`
  const h = (s: string) => { room(14); y += 4; d.setFont('helvetica', 'bold').setFontSize(11).text(t(s), 18, y); y += 6 }
  const p = (s: string, w = 174) => { d.setFont('helvetica', 'normal').setFontSize(9.5); const l = d.splitTextToSize(t(s), w) as string[]; room(l.length * 4.8); d.text(l, 18, y); y += l.length * 4.8 + 1 }
  const row = (k: string, v: string) => { d.setFontSize(9.5).setFont('helvetica', 'normal'); const l = d.splitTextToSize(t(v), 78) as string[]; d.setTextColor(100).text(t(k), 18, y).setTextColor(0).text(l, 58, y); y += l.length * 4.8 + 1 }
  d.setFillColor(...NAVY).rect(0, 0, 210, 3, 'F')
  d.setFont('helvetica', 'bold').setFontSize(16).text('Klassificeringsunderlag', 18, y); y += 6
  d.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110).text('ClearPort · Nordic Trade AB · demodata', 18, y).setTextColor(0); y += 10
  const img = x.image ? await toPng(x.image) : null
  if (img) d.addImage(img, 'JPEG', 144, 16, 48, 48)
  row('Produkt', x.name); row('Riktning', x.direction); row('Ursprung', x.origin); row('Sträcka', `${x.from} till ${x.to}`)
  row('Varukod', x.override ? `${code(x.override.code)} (manuellt vald)` : code(r.taric ?? r.code)); row('HS / KN', `${code(r.hs)} / ${code(r.kn)}`); row('TARIC', r.taric ? code(r.taric) : 'Fastställs i Tulltaxan'); row('Tullsats', `${duty(r.duty)} (${rateLabel(x.override?.code ?? r.taric ?? r.code)})`); row('Säkerhet', `${r.confidence} % (demoläge)`); row('Intern status', x.approved ?? 'Ej godkänd')
  if (x.override) { h('Motivering till manuell ändring'); p(x.override.reason || 'Ingen motivering angiven.') }
  h('Motivering till förslaget'); r.reasons.forEach((s) => p(`- ${s}`))
  if (r.specialist) { h('Kräver mänsklig bedömning'); p(r.specialist) }
  if (x.answers.length) { h('Uppgifter som använts'); x.answers.forEach(([q, a]) => p(`${q} ${a}`)) }
  if (r.alternatives.length) { h('Alternativa koder'); r.alternatives.forEach((a) => p(`- ${code(a.code)}: ${a.when}`)) }
  h('Dokumentationskrav'); p(x.docs.join(', ')); h('Restriktioner och krav'); x.restrictions.forEach((s) => p(`- ${s}`))
  if (r.notes.length) { h('Att tänka på'); r.notes.forEach((s) => p(`- ${s}`)) }
  h('Källor att kontrollera mot'); r.sources.forEach((s) => p(`- ${s.label}${s.url ? `: ${s.url}` : ''}`))
  foot(d, note)
  return d.output('blob')
}
export async function reportPdf(title: string, sub: string, sections: { h: string; rows: [string, string][] }[]): Promise<Blob> {
  const d = await load()
  let y = 22
  d.setFillColor(...NAVY).rect(0, 0, 210, 3, 'F')
  d.setFont('helvetica', 'bold').setFontSize(16).text(t(title), 18, y); y += 6
  d.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110).text(t(sub), 18, y).setTextColor(0); y += 8
  for (const s of sections) {
    if (y > 255) { foot(d, 'Simulerade demodata.'); d.addPage(); y = 20 }
    y += 4; d.setFont('helvetica', 'bold').setFontSize(11).text(t(s.h), 18, y); y += 6
    for (const [k, v] of s.rows) { if (y > 276) { foot(d, 'Simulerade demodata.'); d.addPage(); y = 20 } d.setFont('helvetica', 'normal').setFontSize(9.5); const l = d.splitTextToSize(t(k), 120) as string[]; d.text(l, 18, y); d.text(t(v), 192, y, { align: 'right' }); y += l.length * 4.8 + 1.4 }
  }
  foot(d, 'Simulerade demodata. Beslutsstöd, inte ett myndighetsbeslut.')
  return d.output('blob')
}
