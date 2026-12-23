import { strFromU8, unzipSync } from 'fflate'
import { COUNTRIES, TARIFF } from '@/data/nomenclature'
import { ALL_COUNTRIES, covers, MEASURE_TYPES, PREFERENCE, type Area, type Exclusion, type Measure, type TariffData } from '@/data/tulldata'

const unesc = (s: string) => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const texts = (xml: string) => unesc([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))

/** Delar upp XML på en sluttagg utan att hela filen blir en enda sträng, eftersom TARIC-bladen kan bli mycket stora. */
function* split(data: Uint8Array, end: string): Generator<string> {
  const dec = new TextDecoder(), size = 8_000_000
  let rest = ''
  for (let i = 0; i < data.length; i += size) {
    const parts = (rest + dec.decode(data.subarray(i, i + size), { stream: true })).split(end)
    rest = parts.pop()!
    yield* parts
  }
}
export function* readSheet(file: Uint8Array): Generator<string[]> {
  const z = unzipSync(file, { filter: (f) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name) })
  const shared = z['xl/sharedStrings.xml'] ? [...split(z['xl/sharedStrings.xml'], '</si>')].map(texts) : []
  const sheets = Object.keys(z).filter((n) => n.includes('worksheets')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!sheets.length) throw new Error('Filen innehåller inget kalkylblad.')
  for (const n of sheets) for (const row of split(z[n], '</row>')) {
    const out: string[] = []
    for (const m of row.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = m[1].match(/\br="([A-Z]+)\d+"/)?.[1], t = m[1].match(/\bt="(\w+)"/)?.[1], body = m[2] ?? ''
      const i = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : out.length
      const v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? ''
      out[i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? texts(body) : unesc(v)
    }
    if (out.length) yield Array.from(out, (x) => (x ?? '').trim())
  }
}
/** Datumet då filen sparades, enligt filen själv. */
export function fileDate(file: Uint8Array): string | null {
  const z = unzipSync(file, { filter: (f) => f.name === 'docProps/core.xml' }), x = z['docProps/core.xml']
  const read = (tag: string) => (x ? strFromU8(x).match(new RegExp(`<dcterms:${tag}[^>]*>(\\d{4}-\\d{2}-\\d{2})`))?.[1] : undefined)
  return read('modified') ?? read('created') ?? null
}
/** Excels löpnummer, dd-mm-åååå, dd/mm/åååå eller åååå-mm-dd. Okänt format stoppar inläsningen hellre än att gissas. */
export function toIso(s: string): string | null {
  if (!s) return null
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000).toISOString().slice(0, 10)
  const a = s.match(/^(\d{4})-(\d{2})-(\d{2})/), b = s.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})/)
  if (a) return `${a[1]}-${a[2]}-${a[3]}`
  if (b) return `${b[3]}-${b[2]}-${b[1]}`
  throw new Error(`Okänt datumformat: "${s}". Inläsningen avbryts.`)
}
const goods = (s = '') => s.replace(/\s/g, '').match(/^(\d{10})(\d{2})?$/)
/** Koder som registret använder. Påhittade och upphörda nummer ska inte få en officiell källa. */
export const wantedCodes = () => Object.entries(TARIFF).filter(([, t]) => !t.simulated).map(([c, t]) => t.taric ?? c)

/** Kolumner enligt kommissionens "Explanation for the Taric database extractions", avsnitt 14.2. */
export function readDuties(rows: Iterable<string[]>, codes = wantedCodes(), areas: Record<string, Area> = {}): Measure[] {
  const out: Measure[] = [], origins = new Set([ALL_COUNTRIES, ...Object.keys(COUNTRIES)]), kn = codes.map((c) => c.slice(0, 8))
  let good = 0, bad = 0
  for (const r of rows) {
    const g = goods(r[0]), type = r[11] ?? ''
    if (!g || !/^\d{3}$/.test(type)) { bad++; continue }
    good++
    if (!MEASURE_TYPES[type] || !(origins.has(r[10]) || (areas[r[10]] && PREFERENCE.includes(type))) || !kn.some((c) => covers(g[1], c))) continue
    out.push([g[1], toIso(r[3])!, toIso(r[4]), r[10], type, r[9], r[8], r[1]])
  }
  if (!good || bad > 5 + good / 10) throw new Error(`Filen ser inte ut som Duties Import: ${good} rader kunde läsas och ${bad} inte.`)
  if (!out.some((m) => m[4] === '103')) throw new Error('Ingen vanlig tullsats (åtgärdstyp 103) hittades för registrets koder.')
  return out
}
/** Landgrupper där något av registrets länder utanför EU ingår. Kolumnerna följer rubrikerna i Geographical areas composition. */
export function readAreas(rows: Iterable<string[]>): Record<string, Area> {
  const out: Record<string, Area> = {}
  let good = 0
  for (const r of rows) {
    if (!/^\d{4}$/.test(r[0] ?? '') || !/^[A-Z]{2}$/.test(r[5] ?? '')) continue
    good++
    if (r[0] === ALL_COUNTRIES || !COUNTRIES[r[5]] || COUNTRIES[r[5]].eu) continue
    ;(out[r[0]] ??= { name: r[4], start: toIso(r[1])!, end: toIso(r[10] ?? ''), members: [] }).members.push([r[5], toIso(r[8])!, toIso(r[9] ?? '')])
  }
  if (!good) throw new Error('Filen ser inte ut som Geographical areas composition.')
  return out
}
/** Undantag från de inlästa åtgärderna. Landskoden står i sista kolumnen, trots att rubriken "Excluded country code" hör till namnet. */
export function readExclusions(rows: Iterable<string[]>, measures: Measure[]): Exclusion[] {
  const known = new Set(measures.map((m) => [m[0], m[1], m[3], m[4], m[7]].join(' '))), out: Exclusion[] = []
  let good = 0
  for (const r of rows) {
    const g = goods(r[0]), land = r[10] ?? ''
    if (!g || !/^\d{3}$/.test(r[9] ?? '')) continue
    if (!/^[A-Z]{2}$/.test(land)) throw new Error(`Okänd landskod i undantagen: "${land}". Inläsningen avbryts.`)
    good++
    const x: Exclusion = [g[1], toIso(r[3])!, r[8], r[9], r[1], land]
    if (COUNTRIES[land] && known.has(x.slice(0, 5).join(' '))) out.push(x)
  }
  if (!good) throw new Error('Filen ser inte ut som Measure exclusions.')
  return out
}
/** Kolumner enligt samma dokument, avsnitt 6.2. Andra produktlinjer än 80 är bara mellanrubriker. Alla TARIC-nummer under registrets KN-nummer behålls. */
export function readNomenclature(rows: Iterable<string[]>, codes = wantedCodes()): TariffData['codes'] {
  // Varje eftersökt KN-nummer får en post, även tom. Då skiljs en kod som saknas i källan från en som aldrig lästes in.
  const want = new Set(codes.map((c) => c.slice(0, 8))), out: TariffData['codes'] = Object.fromEntries([...want].map((c) => [`${c}00`, []]))
  let good = 0
  for (const r of rows) {
    const g = goods(r[0])
    if (!g) continue
    good++
    if ((g[2] && g[2] !== '80') || !want.has(g[1].slice(0, 8))) continue
    ;(out[g[1]] ??= []).push({ start: toIso(r[1])!, end: toIso(r[2]), text: r[6] ?? '' })
  }
  if (!good) throw new Error('Filen ser inte ut som en Nomenclature-fil.')
  return out
}
