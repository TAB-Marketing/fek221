import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

export function download(name: string, data: Blob | string, type = 'text/plain') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export type Cell = string | number | null | undefined
export type Row = Record<string, string>

/** Celler som börjar med =, +, - eller @ kan tolkas som formler i Excel och får därför ett inledande citattecken. */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s)
export const toCsv = (head: string[], rows: Cell[][]) =>
  '\ufeff' + [head, ...rows].map((r) => r.map((c) => { const s = typeof c === 'number' ? String(c).replace('.', ',') : safe(c ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(';')).join('\r\n')

export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\ufeff/, '')
  const first = t.split(/\r?\n/, 1)[0]
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  const out: string[][] = [[]]
  let cur = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === sep) { out[out.length - 1].push(cur); cur = '' }
    else if (c === '\n') { out[out.length - 1].push(cur); cur = ''; out.push([]) }
    else if (c !== '\r') cur += c
  }
  out[out.length - 1].push(cur)
  return out.filter((r) => r.some((x) => x.trim()))
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

/** Minimal xlsx-skrivare: ett blad, rubrikrad i fetstil och fryst överst. */
export function toXlsx(sheet: string, head: string[], rows: Cell[][]): Blob {
  const cell = (c: Cell, r: number, i: number, s = 0) => (c === null || c === undefined || c === '' ? '' : typeof c === 'number' ? `<c r="${col(i)}${r}"><v>${c}</v></c>` : `<c r="${col(i)}${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(c)}</t></is></c>`)
  const xml = [`<row r="1">${head.map((h, i) => cell(h, 1, i, 1)).join('')}</row>`, ...rows.map((r, n) => `<row r="${n + 2}">${r.map((c, i) => cell(c, n + 2, i)).join('')}</row>`)].join('')
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006'
  const f = (s: string) => strToU8(H + s)
  const zip = zipSync({
    '[Content_Types].xml': f(`<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    '_rels/.rels': f(`<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': f(`<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${esc(sheet.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': f(`<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': f(`<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
    'xl/worksheets/sheet1.xml': f(`<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${head.map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(12, h.length + 4)}" customWidth="1"/>`).join('')}</cols><sheetData>${xml}</sheetData></worksheet>`),
  }, { level: 6 })
  return new Blob([zip as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
export function parseXlsx(data: Uint8Array): string[][] {
  // Bara de XML-delar som behövs packas upp, och orimligt stora delar hoppas över
  const z = unzipSync(data, { filter: (f) => /^xl\/(sharedStrings|workbook|worksheets\/sheet\d+)\.xml$/.test(f.name) && f.originalSize < 80_000_000 })
  const doc = (n: string) => (z[n] ? new DOMParser().parseFromString(strFromU8(z[n]), 'application/xml') : null)
  const text = (e: Element) => [...e.getElementsByTagName('t')].map((t) => t.textContent ?? '').join('')
  const shared = [...(doc('xl/sharedStrings.xml')?.getElementsByTagName('si') ?? [])].map(text)
  const name = z['xl/worksheets/sheet1.xml'] ? 'xl/worksheets/sheet1.xml' : Object.keys(z).filter((n) => n.includes('worksheets')).sort()[0]
  const sheet = name ? doc(name) : null
  if (!sheet) throw new Error('Filen innehåller inget läsbart kalkylblad.')
  return [...sheet.getElementsByTagName('row')].map((r) => {
    const out: string[] = []
    for (const c of [...r.getElementsByTagName('c')]) {
      const ref = (c.getAttribute('r') ?? '').replace(/\d/g, '')
      const i = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : out.length
      const v = c.getElementsByTagName('v')[0]?.textContent ?? ''
      const t = c.getAttribute('t')
      while (out.length < i) out.push('')
      out[i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? text(c) : v
    }
    return out
  }).filter((r) => r.some((x) => x?.trim()))
}
export async function readTable(file: File): Promise<Row[]> {
  if (/\.xls$/i.test(file.name)) throw new Error('Det äldre formatet .xls stöds inte. Spara filen som .xlsx eller .csv.')
  const rows = /\.xlsx$/i.test(file.name) ? parseXlsx(new Uint8Array(await file.arrayBuffer())) : parseCsv(await file.text())
  if (rows.length < 2) throw new Error('Filen saknar datarader. Första raden ska innehålla rubriker.')
  const head = rows[0].map((h) => h.trim().toLowerCase())
  return rows.slice(1, 20_001).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}
export const columnOf = (r: Row, ...names: string[]) => { for (const n of names) for (const k of Object.keys(r)) if (k === n || k.startsWith(n)) if (r[k]) return r[k]; return '' }
