import { countryFromText } from '@/data/nomenclature'
import { formNumber, parseNumber } from '@/lib/format'
import type { Box, DocLine } from '@/data/types'

/**
 * Läser varurader ur tabeller i en PDF. En PDF saknar tabeller: den består av textbitar med koordinater.
 * Rubrikraden hittas på sina ord, och varje textbit under den förs till en kolumn efter läge.
 * Det som inte går att läsa säkert hamnar i `issues`. Granskningen varnar för varje sådan punkt.
 */
export interface Item { str: string; x: number; y: number; w: number; h: number; page: number; /** Teckenhöjden räknad i sidans bredd. */ em: number; turned?: boolean; from?: Item }
type Kind = keyof DocLine | 'grossWeight' | 'packages' | 'unit' | 'other' | 'weak'
interface Cell { text: string; x: number; r: number; y: number; h: number; items: Item[] }
interface Row { cells: Cell[]; base: number; h: number; page: number }
interface Column { kind: Kind; x: number; r: number; label: string }
type Stated = 'quantity' | 'netWeight' | 'grossWeight' | 'packages' | 'amount'
export interface TableResult {
  lines: DocLine[]
  issues: string[]
  /** Summor som dokumentet självt anger. Räknas aldrig fram här. */
  stated: Partial<Record<Stated, string>>
  /** Frakt, försäkring, rabatt och liknande som ingår i totalbeloppet men inte är varor. */
  extra: number
  boxes: Partial<Record<keyof DocLine, Box>>
  /** Textbitar som hör till tabellen. De ska inte tolkas som dokumentets huvuduppgifter. */
  used: Set<Item>
  /** Decimaltecknet i dokumentet, när det går att avgöra. */
  decimal?: '.' | ','
}

const NUMERIC = new Set<Kind>(['quantity', 'unitPrice', 'netWeight', 'grossWeight', 'amount', 'packages'])
const CUR = 'USD|EUR|SEK|GBP|CNY|RMB|NOK|DKK|CHF|JPY|HKD|PLN|kr'
const UNIT = "pcs?|pieces?|pce|st|stk|styck|ea|each|units?|enheter|sets?|pairs?|prs|par|nos?|kgs?|kilos?|ctns?|cartons?|pkgs?|packages?|pallets?|plts?|kolli|kollin|boxes|kartonger|pallar"
const COUNTED = /^(pcs?|pieces?|pce|st|stk|styck|ea|each|units?|enheter|sets?|pairs?|prs|par|nos?)\.?$/i
const TOTAL = /^(?:(?:grand|sub|invoice|net)[\s-]*)?total(?:t|s)?\b|^total(?:belopp|summa)|^summa\b|^delsumma|^att betala|^amount due|^balance due|^sum\b|^slutsumma/i
const CHARGE = /\b(freight|frakt|insurance|försäkring|discount|rabatt|handling|packing (?:charge|cost|fee)|shipping|postage|porto|vat|moms|surcharge|tillägg|avgift|fee|deposit|förskott)\b/i
const CARRIED = /carried (?:forward|over)|brought forward|^\(?continued|^fortsättning|^att transportera|^transport(?:eras|erat)?\b(?=[\s\d.,]*$)|^(?:page|sida) \d+|^\d+\s*(?:\/|of|av)\s*\d+$/i
/** "Total freight" och "Summa moms" är summan av en avgift. "Total incl. VAT" är dokumentets summa. */
const CHARGE_TOTAL = new RegExp(`^(?:(?:sub[\\s-]*)?total(?:t|s)?|summa|sum)\\s*(?:amount\\s*)?(?:of\\s*|for\\s*|av\\s*)?:?\\s*${CHARGE.source}`, 'i')
/** Etiketten utan talet sist, till exempel "Total net weight (lbs)" ur "Total net weight (lbs): 10". */
const labelOf = (s: string) => s.replace(new RegExp(`[\\s:=]*(?:(?:${CUR}|[$€£¥])\\s*)?-?\\d[\\d\\s.,]*(?:\\s*(?:${CUR}))?\\s*$`, 'i'), '').trim()
/** Sant när en avgift redan ingår i priserna, till exempel "varav moms" och "VAT included". */
const isIncluded = (s: string) => { const t = labelOf(s); return /^(?:varav|of which|including|inklusive)\b/i.test(t) || !/\b(?:not|ej|inte|excluded)\b/i.test(t) && /\b(?:included|inkluderad|inräknad)\b|\bingår\b|\b(?:incl|inkl|inclusive|inklusive)\.?\)?$/i.test(t) }
/** Vilka slags avgifter en text nämner. En allmän avgift kan täcka alla utom moms. */
const CHARGE_TYPES: [string, RegExp][] = [['frakt', /\b(?:freight|frakt|shipping|postage|porto)\b/i], ['försäkring', /\b(?:insurance|försäkring)/i], ['rabatt', /\b(?:discount|rabatt)\b/i], ['hantering', /\bhandling\b/i], ['emballage', /\bpacking\b/i], ['moms', /\b(?:vat|moms)\b/i], ['handpenning', /\b(?:deposit|förskott)\b/i]]
const chargeTypes = (s: string) => CHARGE_TYPES.filter(([, re]) => re.test(s)).map(([k]) => k)
const covers = (sum: string, item: string) => { const a = chargeTypes(sum), b = chargeTypes(item); return a.length ? b.length > 0 && b.every((k) => a.includes(k)) : !b.includes('moms') }
const END = /^(?:bank|iban|swift|bic|payment|betalning|terms|remarks?|notes?|anmärkning|signature|signed|authori[sz]ed|we (?:hereby|certify)|the exporter|say\b|amount in words|country of origin of|beneficiary)/i

/** Avgör vad en kolumnrubrik avser. Ordningen spelar roll: "Total qty" är ett antal, inte ett belopp. */
export function columnKind(label: string): Kind | null {
  const t = label.toLowerCase().replace(/\s+/g, ' ').replace(/[:*]/g, '').trim()
  if (!t || t.length > 60) return null
  const bare = t.replace(/\([^)]*\)/g, '').trim() || t
  if (/\bh\.? ?s\.?\b(?!.*descr)|\bhts\b|tariff|commodity (?:code|no)|varukod|taric|\bcn[ -]?code|kn-?(?:nr|kod)|stat(?:istiskt|istical)?\.? ?(?:nr|nummer|no|number)|customs code/.test(t)) return 'hsCode'
  if (/origin|ursprung|made in|\bcoo\b/.test(t)) return 'origin'
  if (/(?:\/|\bper\b|\bà\b)\s*(?:ctn|carton|pkg|package|box|pallet|kolli|kartong)/.test(t)) return 'other'
  const weight = /weight|\bwt\b|vikt|\b[ng]\.? ?w\.?(?=\W|$)|\bkgs?\b/.test(t)
  if (weight && /(?:\/|\bper\b)\s*(?:pc|unit|st|ea)|unit (?:net |gross )?w|styckvikt|each/.test(t)) return 'other'
  if (/\bn\.? ?w\.?(?=\W|$)|\bnet\b.*(?:weight|wt|kg)|nett?o ?-?vikt|^nett?o ?(?:\(?kgs?\)?)$/.test(t)) return 'netWeight'
  if (/\bg\.? ?w\.?(?=\W|$)|\bgross\b|brutto/.test(t)) return 'grossWeight'
  if (weight) return 'other'
  if (/discount|rabatt|\bvat\b|moms|\btax\b|\bduty\b|\bcbm\b|volume|volym|measurement|dimension|marks/.test(t)) return 'other'
  if (/cartons?|\bctns?\b|packages?|\bpkgs?\b|kollin?\b|pallets?|\bboxes\b|kartonger/.test(t)) return 'packages'
  if (/unit (?:price|cost|value|rate)|price ?(?:\/|per|each)|[áà] ?-?pris|styckpris|pris per|pris ?\/|\bu\/p\b|enhetspris/.test(t)) return 'unitPrice'
  if (/q'?ty|quantity|\bantal\b|kvantitet|^(?:total )?(?:pcs|pieces|units)$|no\.? of (?:pcs|pieces|units)/.test(t)) return 'quantity'
  if (/amount|belopp|line total|\bext(?:ended|\.)|^total\b|total (?:price|value|cost)|summa|\bvalue\b|värde/.test(t)) return 'amount'
  if (/\bprice\b|\bpris\b|^rate$/.test(t)) return 'unitPrice'
  if (/^(?:unit|uom|u\/m|enhet|enh\.?)$/.test(bare)) return 'unit'
  if (/descri|beskriv|benämning|\bgoods\b|commodity|product name|produktnamn|varuslag|item name/.test(t)) return 'description'
  if (/(?:art(?:icle|ikel)?|item|part|product|produkt|material|model|style|stock|supplier|leverantörens?)\.? ?(?:no|nr|number|nummer|code|kod|#|id)(?:\W|$)|\bsku\b|\bp\/n\b|\bartnr\b/.test(t)) return 'article'
  if (/^(?:article|artikel|item|items|model|product|products|produkt|material|code|kod|ref\.?|reference|#|no\.?|nr\.?|pos\.?|line|rad|s\/?n|sr\.? ?no\.?)$/.test(bare)) return 'weak'
  return null
}
const TAIL = new RegExp(`^[(\\[]?(?:${CUR}|kgs?|lbs?|g|pcs|st|no\\.?|nr\\.?|number|code|kod|weight|vikt|price|pris|amount|of goods|goods|origin|unit|mm|cm|cbm|m3)[)\\]]?\\.?$`, 'i')

const strip = (s: string) => s.replace(new RegExp(`(^|[\\s\\d(])(?:${CUR})(?=$|[\\s\\d).])`, 'gi'), '$1').replace(/[$€£¥]/g, '')
/** Sant när texten är ett tal, eventuellt med valuta eller enhet. Datum och artikelnummer räknas inte. */
const isNum = (s: string) => /^-?\s*(?:\d{1,3}(?:\s\d{3})+|\d[\d.,]*)(?:[.,]\d+)?-?$/.test(strip(s).replace(new RegExp(`(?<=[\\d\\s])(?:${UNIT})\\.?\\s*$`, 'i'), '').trim())

/** Beloppet sist i en text, till exempel "Moms 25 % 30 198,13". */
const tailOf = (s: string) => s.match(new RegExp(`((?:(?<![\\wåäö])-)?\\d[\\d\\s.,]*)(?:${CUR})?\\s*$`, 'i'))?.[1].trim()
/** Vad en summa med egen etikett gäller, till exempel "Total quantity: 10". Null när det är något som inte jämförs, undefined när etiketten inte säger det. */
function totalKind(s: string): Kind | null | undefined {
  if (/\b(?:net(?:to)?\s*(?:weight|wt|mass)|n\.?\s?w\b)|nettovikt/i.test(s)) return 'netWeight'
  if (/\b(?:gross\s*(?:weight|wt|mass)|g\.?\s?w\b)|bruttovikt/i.test(s)) return 'grossWeight'
  if (/\b(?:weight|wt|volume|cbm|measurement|m3)\b|m³|vikt|volym/i.test(s)) return null
  if (/\b(?:packages|pkgs|cartons|ctns|pallets|plts|kollin?|kartonger|pallar)\b|^antal kolli/i.test(s)) return 'packages'
  if (/\b(?:quantity|qty|pieces|pcs|units|antal)\b/i.test(s)) return 'quantity'
  return undefined
}
/** Skriver minustal på ett sätt, även när de står som (100.00), 100.00- eller med ett typografiskt minustecken. */
function signed(s: string): string {
  const amount = `(?:(?:${CUR}|[$€£¥])\\s*)?\\d[\\d\\s.,]*[.,]\\d{2}(?:\\s*(?:${CUR}))?`, head = TOTAL.test(s) ? '^(.*?[\\s:])?' : '^()'
  return s.replace(/(^|[\s:])[\u2212\u2013](?=(?:[A-Z]{3}\s*|[$€£¥]\s*)?\d)/g, '$1-')
    .replace(new RegExp(`${head}\\(\\s*(${amount})\\s*\\)$`, 'i'), '$1-$2').replace(new RegExp(`${head}(${amount})\\s?[-\\u2212\\u2013]$`, 'i'), '$1-$2')
    .replace(new RegExp(`(^|[\\s:])-(${CUR})\\s*(?=\\d)`, 'i'), '$1$2 -')
}
/** Slår ihop textbitar till celler. Ordmellanrum är ungefär en fjärdedel av teckenhöjden, kolumnmellanrum är bredare. */
function toRows(items: Item[]): Row[] {
  const parts = items.filter((i) => !i.turned).flatMap((i) => {
    // Vissa program skriver hela raden som en text och fyller ut med blanksteg
    if (!/\S\s{3,}\S/.test(i.str)) return [i]
    const out: Item[] = [], per = i.w / i.str.length
    for (const m of i.str.matchAll(/\S+(?:\s{1,2}\S+)*/g)) out.push({ ...i, str: m[0], x: i.x + m.index * per, w: m[0].length * per, from: i.from ?? i })
    return out
  })
  const base = (i: Item) => i.y + i.h * 0.76
  parts.sort((a, b) => a.page - b.page || base(a) - base(b))
  const rows: { items: Item[]; base: number; page: number }[] = []
  for (const i of parts) {
    const last = rows.at(-1)
    if (last && last.page === i.page && base(i) - last.base < Math.min(i.h, last.items[0].h) * 0.35) last.items.push(i)
    else rows.push({ items: [i], base: base(i), page: i.page })
  }
  return rows.map((r) => {
    const cells: Cell[] = []
    for (const i of r.items.sort((a, b) => a.x - b.x)) {
      const c = cells.at(-1), em = i.em, gap = c ? i.x - c.r : 0
      // I ett teckensnitt med fast bredd är mellanslaget lika brett som bokstäverna
      const fixed = (x: Item) => Math.abs(x.w / x.str.length / x.em - 0.6) < 0.006, wide = c && fixed(i) && c.items.every(fixed) ? 0.75 : 0.35
      if (c && gap < em * wide) { c.text += (gap > em * 0.12 && !/\s$/.test(c.text) && !/^\s/.test(i.str) ? ' ' : '') + i.str; c.r = Math.max(c.r, i.x + i.w); c.items.push(i) }
      else cells.push({ text: i.str, x: i.x, r: i.x + i.w, y: i.y, h: i.h, items: [i] })
    }
    for (const c of cells) c.text = c.text.replace(/\s+/g, ' ').trim()
    return { cells: cells.filter((c) => c.text), base: r.base, h: Math.max(...r.items.map((i) => i.h)), page: r.page }
  })
}

const PHRASE = new RegExp(`^(?:${[
  "(?:item|article|part|style|material|product|model) (?:no|number|code)\\.?", 'artikelnr', 'artikelnummer', 'sku', 'description(?: of goods)?', 'goods', 'commodity', 'benämning', 'varubeskrivning', 'beskrivning',
  'h\\.?s\\.? code', 'commodity code', 'varukod', '(?:country of )?origin', 'ursprung(?:sland)?', '(?:total )?(?:qty|quantity)\\.?', 'antal', 'unit', 'enhet', 'uom', '(?:unit )?price', '[áà]-?pris', 'pris',
  '(?:line )?total', '(?:total )?amount', 'belopp', 'net (?:weight|wt)\\.?', 'n\\.?w\\.?', 'nettovikt', 'gross (?:weight|wt)\\.?', 'g\\.?w\\.?', 'bruttovikt', 'ctns', 'cartons', 'packages', 'kolli', 'cbm', 'currency', 'valuta',
].join('|')})(?: \\((?:kgs?|pcs|${CUR})\\))?$`, 'i')
/** Delar "Net weight Gross weight" när tätt ställda rubriker har lästs som en text. Bara kända rubriker delas. */
function splitLabel(c: Cell): Cell[] {
  const words = [...c.text.matchAll(/\S+/g)], out: Cell[] = [], per = (c.r - c.x) / c.text.length
  for (let i = 0; i < words.length;) {
    let j = words.length
    while (j > i && !PHRASE.test(words.slice(i, j).map((w) => w[0]).join(' '))) j--
    if (j === i) return [c]
    const from = words[i].index, to = words[j - 1].index + words[j - 1][0].length
    out.push({ ...c, text: c.text.slice(from, to), x: c.x + from * per, r: c.x + to * per }); i = j
  }
  return out.length ? out : [c]
}
/** Söker en rubrikrad som börjar på rad `at`. Rubriker kan vara brutna över flera rader och centrerade i höjdled. */
function windowAt(rows: Row[], at: number): { cols: Column[]; size: number; score: number } | null {
  let best: { cols: Column[]; size: number; score: number } | null = null
  const cols: Column[] = []
  for (let n = 0; n < 8; n++) {
    const row = rows[at + n]
    if (!row || (n && (row.page !== rows[at].page || row.base - rows[at].base > row.h * 3.6 || row.base - rows[at + n - 1].base > row.h * 2.2)) || row.cells.some((c) => isNum(c.text))) break
    const tail = n > 0 && row.cells.every((c) => TAIL.test(c.text) && cols.some((k) => c.x < k.r && c.r > k.x))
    // Står rubrikerna tätt kan flera ha hamnat i samma cell
    for (const c of row.cells.flatMap((c) => (c.items.length > 1 && !PHRASE.test(c.text) && new Set(c.items.map((i) => columnKind(i.str)).filter(Boolean)).size === c.items.length ? c.items.map((i) => ({ ...c, text: i.str.trim(), x: i.x, r: i.x + i.w })) : splitLabel(c)))) {
      const hit = n ? cols.find((k) => c.x < k.r + 0.002 && c.r > k.x - 0.002) : undefined
      if (hit) { hit.label += ` ${c.text}`; hit.x = Math.min(hit.x, c.x); hit.r = Math.max(hit.r, c.r) } else cols.push({ kind: 'other', x: c.x, r: c.r, label: c.text })
    }
    const now = cols.map((c) => ({ ...c, kind: columnKind(c.label) ?? 'other' as Kind })).sort((a, b) => a.x - b.x)
    const score = new Set(now.map((c) => c.kind).filter((k) => k !== 'other')).size
    if (!best || score > best.score || tail) best = { cols: now, size: n + 1, score }
  }
  return best
}
function headerAt(rows: Row[], at: number) {
  const best = windowAt(rows, at)
  if (!best || best.score < 2) return null
  // En vanlig textrad ovanför rubrikerna ska inte räknas in. Duger rubriken lika bra utan den första raden börjar den senare.
  return best.size > 1 && (windowAt(rows, at + 1)?.score ?? 0) >= best.score ? null : best
}
const usable = (cols: Column[]) => cols.some((c) => c.kind === 'quantity') && cols.some((c) => c.kind === 'article' || c.kind === 'description' || c.kind === 'weak')

/** Fördelar radens celler på kolumnerna från vänster till höger så att det sammanlagda avståndet blir minst. */
function place(cells: Cell[], cols: Column[]): number[] {
  const cost = (c: Cell, k: Column) => {
    const edge = Math.min(Math.abs(c.x - k.x), Math.abs(c.r - k.r), Math.abs((c.x + c.r - k.x - k.r) / 2)), over = Math.min(c.r, k.r) - Math.max(c.x, k.x)
    return (over > 0 ? edge * 0.2 : edge) + (NUMERIC.has(k.kind) && !isNum(c.text) ? 0.25 : 0) + (k.kind === 'description' && isNum(c.text) ? 0.05 : 0)
  }
  // bäst[j] = lägsta kostnad när den senaste cellen ligger i kolumn j
  let state = cols.map((k) => ({ v: cost(cells[0], k), path: [] as number[] })).map((s, j) => ({ v: s.v, path: [j] }))
  for (const c of cells.slice(1)) state = cols.map((k, j) => {
    let b = { v: Infinity, path: [] as number[] }
    for (let i = 0; i <= j; i++) { const v = state[i].v + (i === j ? 0.15 : 0); if (v < b.v) b = { v, path: state[i].path } }
    return { v: b.v + cost(c, k), path: [...b.path, j] }
  })
  return state.reduce((a, b) => (b.v < a.v ? b : a)).path
}

/**
 * Rubriken och värdena är sällan lika breda eller lika justerade. Rader där varje kolumn har ett värde visar var
 * kolumnerna verkligen ligger, eftersom cell nummer n då måste höra till kolumn nummer n.
 */
function learn(cols: Column[], body: Row[]): Column[] {
  const fits = (c: Cell[]) => cols.every((k, i) => !NUMERIC.has(k.kind) || isNum(c[i].text)), full = body.filter((r) => r.cells.length === cols.length && fits(r.cells))
  if (!full.length) return cols
  return cols.map((k, i) => ({ ...k, x: Math.min(...full.map((r) => r.cells[i].x)), r: Math.max(...full.map((r) => r.cells[i].r)) }))
}
/** Delar en cell som täcker flera kolumner, när tätt ställda värden har lästs som en text. */
function splitCell(c: Cell, cols: Column[]): Cell[] {
  const hit = cols.filter((k) => Math.min(c.r, k.r) - Math.max(c.x, k.x) > Math.min(k.r - k.x, c.r - c.x) * 0.3)
  if (hit.length < 2 || !/\s/.test(c.text)) return [c]
  const per = (c.r - c.x) / c.text.length, spaces = [...c.text.matchAll(/\s/g)].map((m) => m.index), cuts: number[] = []
  for (let i = 1; i < hit.length; i++) {
    const edge = ((hit[i - 1].r + hit[i].x) / 2 - c.x) / per, at = spaces.filter((x) => !cuts.includes(x)).sort((a, b) => Math.abs(a - edge) - Math.abs(b - edge))[0]
    if (at !== undefined && Math.abs(at - edge) < 4) cuts.push(at)
  }
  if (!cuts.length) return [c]
  return [...cuts.sort((a, b) => a - b), c.text.length].map((to, i, all) => { const from = i ? all[i - 1] : 0; return { ...c, text: c.text.slice(from, to).trim(), x: c.x + (from + (i ? 1 : 0)) * per, r: c.x + to * per } }).filter((x) => x.text)
}

/** Avgör dokumentets decimaltecken ur tal där det syns, till exempel 23,400.00 eller 12,5. */
function decimalOf(texts: string[]): '.' | ',' | undefined {
  const votes = new Set<'.' | ','>()
  for (const t of texts) for (const m of strip(t).match(/\d[\d\s.,]*\d/g) ?? []) {
    const last = Math.max(m.lastIndexOf('.'), m.lastIndexOf(','))
    if (last < 0) continue
    const sep = m[last] as '.' | ',', rest = m.slice(last + 1), others = m.slice(0, last)
    if (/[.,]/.test(others.replaceAll(sep, '')) || (!others.includes(sep) && rest.length !== 3) || /^0[.,]/.test(m)) votes.add(sep)
  }
  return votes.size === 1 ? [...votes][0] : undefined
}
export function readNumber(text: string, decimal?: '.' | ','): number | null {
  const t = strip(text)
  if (!decimal) return parseNumber(t)
  const m = t.match(/-?\s*\d[\d\s.,]*/)?.[0].replace(/\s/g, '').replace(/[.,]$/, '')
  if (!m) return null
  const group = decimal === '.' ? ',' : '.'
  // En grupp som inte är tre siffror är ingen tusentalsgrupp. Då används den vanliga tolkningen.
  if (new RegExp(`\\${group}(?!\\d{3}(?:\\D|$))`).test(m)) return parseNumber(t)
  const n = Number(m.replaceAll(group, '').replace(decimal, '.'))
  return Number.isFinite(n) ? n : null
}
/** Skriver ett tal så att det alltid läses tillbaka som samma tal. Tre decimaler kan annars tas för tusental. */
export const plain = (n: number) => { const s = String(Math.round(n * 1e6) / 1e6); return /\.\d{3}$/.test(s) ? `${s}0` : s }
const keep = (text: string, n: number, unit = '') => (parseNumber(text) === n ? text : `${plain(n)}${unit}`)
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.0051)

type Values = Partial<Record<Kind, string>>
interface Raw { v: Values; detail: string[]; /** Rubrikerna som raden lästes under. En senare sida kan ha andra enheter. */ cols: Column[]; base: number; page: number; box: Partial<Record<Kind, Cell[]>> }
/** En textrad inne i tabellen. `edge` är en summering eller avgift, som aldrig hör till en vara. */
interface Entry { v: Values; box: Partial<Record<Kind, Cell[]>>; row: Row; anchor: boolean; partial: boolean; cols: Column[]; edge?: boolean }

const labelled = (e: Entry) => /[a-zåäö.]\s*:/i.test(e.row.cells.map((c) => c.text).join(' '))
/**
 * Samlar textrader till varurader. Raden med antalet är radens ankare. Övriga rader hör till varan ovanför eller,
 * när cellerna är centrerade i höjdled, till varan under. Gränsen går vid det största avståndet mellan raderna.
 */
function group(entries: Entry[]): { raws: Raw[]; used: Row[]; unsure: string[] } {
  const unsure: string[] = []
  const gapsOf = (xs: Entry[]) => xs.slice(1).map((e, i) => e.row.base - xs[i].row.base)
  // Ett minsta avstånd mellan ankare visar hur tätt varuraderna ligger
  const anchors = entries.filter((e) => e.anchor), pitch = Math.min(...anchors.slice(1).flatMap((e, i) => (e.row.page === anchors[i].row.page ? [e.row.base - anchors[i].row.base] : [])))
  const idOf = (e: Entry) => e.v.article ?? (e.v.weak && !/^\d{1,3}\.?$/.test(e.v.weak) ? e.v.weak : undefined)
  for (const e of entries) if (e.partial && !e.anchor) {
    const near = anchors.filter((a) => a.row.page === e.row.page).sort((a, b) => Math.abs(a.row.base - e.row.base) - Math.abs(b.row.base - e.row.base))[0]
    const d = near ? Math.abs(near.row.base - e.row.base) : Infinity
    // En rad med eget artikelnummer är en egen vara när den står fritt. Står den tätt kan det vara ett brutet artikelnummer.
    if (idOf(e) && anchors.filter(idOf).length * 2 >= anchors.length && !labelled(e)) {
      if (d >= e.row.h * 1.35 || (d >= pitch * 0.9 && /\d/.test(idOf(e)!) && !/[-/]$/.test(near ? idOf(near) ?? '' : ''))) e.anchor = true
      else if (near && idOf(near) && !/[-/]$/.test(idOf(near)!)) unsure.push(`Raden "${idOf(e)} ${e.v.description ?? ''}" saknar antal och kan vara en egen vara eller en fortsättning på ${idOf(near)}.`)
    } else if (d >= (Number.isFinite(pitch) ? pitch * 0.75 : e.row.h * 0.9)) e.anchor = true
  }
  const parts = new Map<Entry, Entry[]>(), used: Row[] = []
  let centred = false, before: Entry[] = [], last: Entry | null = null
  const give = (to: Entry, xs: Entry[]) => { parts.get(to)!.push(...xs); used.push(...xs.map((x) => x.row)) }
  for (const e of entries) {
    if (last && !e.edge && !last.edge && e.row.page !== last.row.page) {
      // Uppgifter överst på nästa sida kan höra till den sista varan på sidan före
      if (parts.has(last)) give(last, before.filter((x) => x.row.page === last!.row.page))
      before = before.filter((x) => x.row.page === e.row.page); last = null
    }
    if (!e.anchor && !e.edge) { before.push(e); continue }
    if (e.anchor) parts.set(e, [e])
    if (!last || last.edge) {
      if (e.anchor) {
        const chain: Entry[] = []
        for (let i = before.length - 1, y = e.row.base; i >= 0 && y - before[i].row.base < e.row.h * 1.35; i--) { chain.unshift(before[i]); y = before[i].row.base }
        if (chain.length) { centred = true; give(e, chain) }
      }
    } else if (e.edge) give(last, before)
    else if (before.length) {
      const gaps = gapsOf([last, ...before, e]), max = Math.max(...gaps), even = Math.min(...gaps) > max * 0.9
      const cut = !even ? gaps.lastIndexOf(max) : centred ? Math.floor(before.length / 2) : before.length
      give(last, before.slice(0, cut)); give(e, before.slice(cut))
    }
    before = []; last = e
  }
  if (last && !last.edge && before.length) {
    // Efter den sista varan räknas bara rader som följer tätt
    let y = last.row.base; const chain: Entry[] = []
    for (const b of before) { if (b.row.page !== last.row.page || b.row.base - y > b.row.h * 1.8) break; chain.push(b); y = b.row.base }
    give(last, chain)
  }
  const raws = [...parts].map(([e, xs]) => {
    const raw: Raw = { v: { ...e.v }, detail: [], cols: e.cols, base: e.row.base, page: e.row.page, box: { ...e.box } }
    xs.sort((a, b) => a.row.base - b.row.base)
    const cols = new Set<Kind>(xs.flatMap((x) => Object.keys(x.v) as Kind[]))
    for (const x of xs) if (x !== e && labelled(x)) raw.detail.push(x.row.cells.map((c) => c.text).join(' '))
    for (const k of cols) {
      const own = xs.filter((x) => x.v[k] && (x === e || !labelled(x))), text = own.map((x) => x.v[k]!)
      if (NUMERIC.has(k)) { raw.v[k] ??= text.find(isNum) ?? text[0]; if (raw.v[k] && !isNum(raw.v[k]!) && text.length > 1) raw.v[k] = text.find(isNum) ?? raw.v[k] }
      else if (text.length) raw.v[k] = text.reduce((a, t) => (/[-/]$/.test(a) ? a + t : `${a} ${t}`))
      if (own.length) raw.box[k] = own.flatMap((x) => x.box[k] ?? [])
    }
    return raw
  })
  return { raws, used, unsure }
}

export function readRows(items: Item[], titleOf?: (text: string) => string | null): TableResult {
  const res: TableResult = { lines: [], issues: [], stated: {}, extra: 0, boxes: {}, used: new Set() }
  const rows = toRows(items.map((i) => { const str = signed(i.str); return str === i.str ? i : { ...i, str, from: i.from ?? i } })), entries: Entry[] = [], issue = (s: string) => { if (!res.issues.includes(s)) res.issues.push(s) }
  const take = (r: Row) => r.cells.forEach((c) => c.items.forEach((i) => res.used.add(i.from ?? i)))
  const totals: { sub: boolean; v: Values; cols: Column[]; label: string }[] = [], charges: { text: string; amount: string; /** Antal summor som stod före posten. */ after: number; /** Sant för en summa av avgifter, som kan upprepa poster som redan är lästa. */ sum: boolean; included: boolean }[] = []
  let cols: Column[] | null = null, first: Column[] | null = null, closed = false, prev: Row | null = null, page = 0, sawTable = false
  const title = titleOf?.(rows.filter((r) => r.page === rows[0]?.page).slice(0, 6).map((r) => r.cells.map((c) => c.text).join(' ')).join('\n')) ?? null

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], text = r.cells.map((c) => c.text).join(' ')
    if (r.page !== page) {
      page = r.page; prev = null
      // En ny rubrik överst på sidan betyder att filen innehåller ett dokument till
      if (first && titleOf) {
        const own = titleOf(rows.slice(i, i + 6).filter((x) => x.page === page).map((x) => x.cells.map((c) => c.text).join(' ')).join('\n'))
        if (own && title && own !== title) { issue(`Filen innehåller ett annat dokument från sida ${page}. Bara det första är läst. Dela filen och ladda upp delarna var för sig.`); break }
      }
      // Har sidan egna rubriker börjar tabellen där, inte i sidhuvudet
      if (cols && rows.some((x, n) => n >= i && x.page === page && usable(headerAt(rows, n)?.cols ?? []))) cols = null
    }
    const head = headerAt(rows, i)
    if (head && head.score >= 3 || head && usable(head.cols)) {
      rows.slice(i, i + head.size).forEach(take)
      sawTable = true
      if (!usable(head.cols)) { cols = null; i += head.size - 1; continue }
      const kinds = (c: Column[]) => c.map((x) => x.kind).filter((k) => k !== 'other').sort().join()
      if (first && closed && kinds(first) !== kinds(head.cols)) { issue(`Sida ${page} har en tabell till med andra kolumner. Den är inte läst.`); cols = null; i += head.size - 1; continue }
      const from = i + head.size, stop = rows.findIndex((x, n) => n >= from && (x.page !== page || x.cells.some((c) => TOTAL.test(c.text))))
      cols = learn(head.cols, rows.slice(from, stop < 0 ? undefined : stop)); first ??= cols; closed = false; prev = rows[i + head.size - 1]; i += head.size - 1
      continue
    }
    if (!cols) continue
    if (CARRIED.test(text)) { take(r); prev = r; continue }
    // Etiketten och talet kan stå i samma cell, till exempel "Total: 500 PCS"
    const label = r.cells.find((c) => !isNum(c.text))?.text ?? ''
    // "Total station" med eget artikelnummer är en vara, inte en summering
    const asGoods = () => {
      const cs = r.cells.flatMap((c) => splitCell(c, cols!)), to = place(cs, cols!), of = (k: Kind) => cs.find((_, n) => cols![to[n]].kind === k)?.text ?? ''
      const no = of('article') || of('weak')
      return /\d/.test(no) && TOTAL.test(of('description')) && (/[a-z]/i.test(no) || isNum(of('quantity')))
    }
    const chargeTotal = CHARGE_TOTAL.test(text) && !isIncluded(text) && totalKind(text) === undefined && !/\b(?:goods|varor)\b/i.test(text) && cols.some((c) => c.kind === 'amount') && !asGoods()
    const totalRow = !chargeTotal && r.cells.some((c) => TOTAL.test(c.text)) && !asGoods(), cells = !totalRow ? r.cells.flatMap((c) => splitCell(c, cols!)) : r.cells.flatMap((c) => TOTAL.test(c.text) ? [c] : splitCell(c, cols!)).flatMap((c) => {
      const m = TOTAL.test(c.text) ? c.text.match(/^(\D*?)(-?(?:(?:USD|EUR|SEK|GBP|CNY|[$€£¥])\s*)?-?\d.*)$/i) : null
      if (!m) return TOTAL.test(c.text) ? [] : [c]
      return [{ ...c, text: m[2], x: c.x + ((c.r - c.x) * m[1].length) / c.text.length }]
    }).filter((c) => isNum(c.text))
    if (totalRow && !cells.length) continue
    const at = place(cells, cols), v: Partial<Record<Kind, string>> = {}, box: Partial<Record<Kind, Cell[]>> = {}
    cells.forEach((c, n) => { const k = cols![at[n]].kind; if (k === 'other') return; v[k] = v[k] ? `${v[k]} ${c.text}` : c.text; (box[k] ??= []).push(c) })
    const q = v.quantity && isNum(v.quantity) ? v.quantity : undefined
    const id = v.article ?? (v.weak && !/^\d{1,3}\.?$/.test(v.weak) ? v.weak : undefined)
    if (totalRow && !(id && q)) {
      // Säger etiketten vad summan gäller avgör den, annars avgör läget
      const said = cells.length === 1 ? totalKind(text) : undefined
      if (said !== undefined) {
        const kept = said ?? (['netWeight', 'grossWeight'] as const).find((k) => v[k])
        for (const k of Object.keys(v) as Kind[]) delete v[k]
        if (kept) v[kept] = cells[0].text
      }
      // En ensam summa under tabellen, utan egen kolumn, är ett belopp
      const only = said === undefined && cells.length === 1 && !cols.some((c) => NUMERIC.has(c.kind) && cells[0].x < c.r + 0.02 && cells[0].r > c.x - 0.02)
      if (only) { delete v[cols[at[0]].kind]; if (!/kg|pcs|ctn/i.test(cells[0].text)) v.amount = cells[0].text }
      // Beloppet står nästan alltid längst till höger, även när rubriken hamnar i en annan kolumn
      const lastCell = cells.at(-1)!
      if (said === undefined && cols.some((c) => c.kind === 'amount') && !v.amount && !/kg|pcs|ctn/i.test(lastCell.text) && at.at(-1)! >= cols.findIndex((c) => c.kind === 'unitPrice')) { v.amount = lastCell.text; if (v.unitPrice === lastCell.text) delete v.unitPrice }
      totals.push({ sub: /sub|delsumma/i.test(text), v, cols, label: labelOf(r.cells.filter((c) => !isNum(c.text)).map((c) => c.text).join(' ')) }); take(r)
      if (!/sub|delsumma/i.test(text)) closed = true
      entries.push({ v: {}, box: {}, row: r, cols, anchor: false, partial: false, edge: true }); prev = r; continue
    }
    const money = v.amount ?? v.unitPrice
    // "Shipping box" i hundra exemplar är en vara, inte en fraktkostnad
    const fee = chargeTotal || CHARGE.test(text) && (!id || (CHARGE.test(id) && !/[a-z]-?\d/i.test(id))) && (!q || readNumber(q) === 1) && cols.some((c) => c.kind === 'amount')
    if (fee && entries.some((e) => e.anchor) && (money && isNum(money) || cells.some((c) => isNum(c.text)) || tailOf(text))) {
      const amount = v.amount && isNum(v.amount) ? v.amount : cells.filter((c) => isNum(c.text)).at(-1)?.text ?? tailOf(text)!
      charges.push({ text: label || text, amount: /discount|rabatt|less|avdrag/i.test(text) && !amount.includes('-') ? `-${amount}` : amount, after: totals.length, sum: chargeTotal, included: isIncluded(cells.some((c) => isNum(c.text)) ? r.cells.filter((c) => !isNum(c.text)).map((c) => c.text).join(' ') : text) }); take(r); entries.push({ v: {}, box: {}, row: r, cols, anchor: false, partial: false, edge: true }); prev = r; continue
    }
    if (chargeTotal) continue
    if (!closed && (END.test(text) || (prev && entries.some((e) => e.anchor) && r.base - prev.base > Math.max(r.h * 5, 0.06)))) closed = true
    const needsAmount = cols.some((c) => c.kind === 'amount')
    if (closed && !(id && q && (!needsAmount || v.amount && isNum(v.amount)))) continue
    entries.push({
      v, box, row: r, cols, anchor: !!q && !!(id || v.description || v.amount),
      partial: !q && !!((id && (v.description || v.amount || v.netWeight)) || (v.amount && isNum(v.amount) && v.description)),
    })
    prev = r
  }
  const { raws, used, unsure } = group(entries)
  unsure.forEach(issue)
  raws.forEach((r) => entries.filter((e) => e.row.page === r.page && e.row.base === r.base).forEach((e) => take(e.row)))
  used.forEach(take)
  if (!raws.length) {
    if (sawTable) issue('Dokumentet har en tabell, men varuraderna kunde inte läsas.')
    return res
  }

  // Kolumner vars rubrik inte räcker, till exempel "Item": löpnummer, artikelnummer eller benämning
  const weak = raws.map((r) => r.v.weak ?? ''), serial = weak.every((w) => /^\d{1,3}\.?$/.test(w) || !w)
  // Finns en benämning är den oklara kolumnen artikelnumret, annars är den benämningen
  const isId = first!.some((c) => c.kind === 'description') && !first!.some((c) => c.kind === 'article'), isText = !first!.some((c) => c.kind === 'description')
  if (!serial) for (const r of raws) { if (isId) r.v.article ??= r.v.weak; else if (isText) r.v.description ??= r.v.weak }
  const dup = (['quantity', 'netWeight', 'unitPrice', 'amount', 'article'] as Kind[]).filter((k) => first!.filter((c) => c.kind === k).length > 1)
  if (dup.length) issue(`Tabellen har flera kolumner för ${dup.map((k) => ({ quantity: 'antal', netWeight: 'nettovikt', unitPrice: 'pris', amount: 'belopp', article: 'artikelnummer' })[k as 'quantity']).join(' och ')}. Kontrollera vilken som gäller.`)
  const colLabel = (k: Kind, cols: Column[]) => cols.find((c) => c.kind === k)?.label ?? ''

  const all = [...raws.flatMap((r) => (['quantity', 'unitPrice', 'netWeight', 'amount'] as const).map((k) => r.v[k] ?? '')), ...totals.flatMap((t) => (['netWeight', 'grossWeight', 'amount'] as const).map((k) => t.v[k] ?? '')), ...charges.map((c) => c.amount)]
  const dec = decimalOf(all)
  res.decimal = dec
  // Andra läsningar prövas bara när dokumentet inte visar vilket decimaltecken det använder. Annars skulle ett verkligt räknefel kunna läsas bort.
  const alts = (t?: string) => [...new Set((t ? dec ? [readNumber(t, dec)] : [parseNumber(strip(t)), formNumber(strip(t))] : []).filter((n): n is number => n !== null))]
  const hazy = (t?: string) => !!t && !dec && parseNumber(strip(t)) !== formNumber(strip(t)) && (/\.\d{3}\D*$/.test(t) || /[åäö]|antal|pris|vikt|belopp/i.test(first!.map((c) => c.label).join(' ')))
  // Enheten kan stå i cellen eller bara i rubriken. Allt annat än kilo och styck varnas det för.
  const foreign = (text: string, label: string) => { const u = text.match(/\d\s*([a-z]+)\.?\s*$/i)?.[1]; return u ? !/^(?:kgs?|kilos?|kilograms?)$/i.test(u) : /(?:^|[^a-z])(?:lbs?|pounds?|g|gr|grams?|gram|oz|ounces?|t|tons?|tonnes?|ton|mt)\)?\.?\s*$/i.test(label) }
  const countedIn = (cols: Column[]) => { const m = colLabel('quantity', cols).match(/\(([a-zåäö]+)\.?\)|\b(doz(?:ens?)?|dz|dussin|gross|met(?:er|re)s?|mtrs?|lit(?:er|re)s?|rolls?|rullar)\b/i), u = m?.[1] ?? m?.[2] ?? ''; return /^(?:total|totalt|ordered|shipped|levererat)$/i.test(u) ? '' : u }

  const spaced: string[] = []
  raws.forEach((r, n) => {
    const d = r.detail.join(' '), v = r.v, pick = (re: RegExp) => d.match(re)?.[1]?.trim()
    const labelled = !v.article ? pick(/(?:article|art\.?|item|part|sku|artikel(?:nummer|nr)?)\s*(?:no|nr|number)?\.?\s*[:#]\s*([A-Z0-9][A-Z0-9./-]{2,})/i) : undefined
    let article = (v.article ?? labelled ?? '').trim()
    let description = (v.description ?? '').trim()
    if (!article) {
      const lead = description.match(/^([A-Z]{0,6}[-.]?\d{3,}[A-Z0-9.-]*|[A-Z0-9]+-[A-Z0-9-]*\d[A-Z0-9-]*)[\s,:]+(?=\S)/)
      if (lead) { article = lead[1]; description = description.slice(lead[0].length); issue(`Rad ${n + 1}: artikelnumret ${article} är hämtat ur varubeskrivningen, eftersom tabellen saknar en kolumn för det.`) }
    }
    const name = article || description.slice(0, 30) || `på sida ${r.page}`
    if (!article) issue(`Rad ${n + 1} (${name}) saknar artikelnummer och kan inte jämföras med registret.`)
    const hs = v.hsCode?.match(/\d{4}[ .]?\d{2}(?:[ .]?\d{2}){0,2}/)?.[0] ?? pick(/(?:hs|h\.s\.|hts|tariff|commodity|varukod|taric|stat\.? ?nr)\s*(?:code|no|nr)?\.?\s*[:]?\s*(\d{4}[ .]?\d{2}(?:[ .]?\d{2}){0,2})/i) ?? ''
    if (v.hsCode && !hs) issue(`Rad ${n + 1} (${name}): varukoden ${v.hsCode} kunde inte tolkas.`)
    const origin = v.origin ?? (pick(/(?:country of origin|origin|ursprung(?:sland)?|made in)\s*[:]?\s*([A-Za-zÅÄÖåäö. ]{2,30})/i) && countryFromText(d.match(/(?:origin|ursprung(?:sland)?|made in)\s*:?\s*([^,;]{2,30})/i)?.[1] ?? '') ? d.match(/(?:origin|ursprung(?:sland)?|made in)\s*:?\s*([A-Za-zÅÄÖåäö]+(?: (?!net|gross|hs|art)[A-Za-zÅÄÖåäö]+)?)/i)?.[1] : undefined) ?? ''
    const net = v.netWeight ?? pick(/(?:net\s*(?:weight|wt)|nettovikt|n\.w\.)\s*[:.]?\s*(\d[\d\s.,]*\s*(?:kgs?|lbs?|g)\b)/i) ?? ''

    // Antal gånger pris ska ge beloppet. Det avgör också om 1.234 är ett decimaltal eller ett tusental.
    let q = v.quantity && isNum(v.quantity) ? readNumber(v.quantity, dec) : null, u = v.unitPrice ? readNumber(v.unitPrice, dec) : null, a = v.amount ? readNumber(v.amount, dec) : null, settled = false
    if (q !== null && u !== null && a !== null) {
      settled = near(q * u, a)
      if (!settled) search: for (const qq of alts(v.quantity)) for (const uu of alts(v.unitPrice)) for (const aa of alts(v.amount)) if (near(qq * uu, aa)) { q = qq; u = uu; a = aa; settled = true; break search }
      // 10 × 1.250 = 12.500 går ihop både med decimaltal och med tusental, och då avgör räkningen ingenting
      if (settled && !dec) settled = alts(v.quantity).flatMap((qq) => alts(v.unitPrice).flatMap((uu) => alts(v.amount).filter((aa) => near(qq * uu, aa)))).length === 1
    }
    const unit = (v.quantity?.match(/\d\s*([a-zåäö]+\.?)\s*$/i)?.[1] ?? v.unit ?? countedIn(r.cols)).trim(), odd = unit && !COUNTED.test(unit)
    if (odd) { issue(`Rad ${n + 1} (${name}): antalet anges i ${unit}, inte i styck (${v.quantity}).`); q = null }
    else if (q === null) issue(`Rad ${n + 1} (${name}): antalet kunde inte läsas${v.quantity ? ` (${v.quantity})` : ''}.`)
    else if (!Number.isInteger(q)) issue(`Rad ${n + 1} (${name}): antalet är inte ett heltal (${v.quantity}). Kontrollera det.`)
    if (!settled) for (const k of ['quantity', 'unitPrice', 'amount'] as const) if (hazy(v[k])) issue(`Rad ${n + 1} (${name}): ${v[k]} kan läsas både som decimaltal och som tusental.`)
    if (hazy(net)) issue(`Rad ${n + 1} (${name}): vikten ${net} kan läsas både som decimaltal och som tusental.`)
    if (first!.some((c) => c.kind === 'unitPrice') && u === null) issue(`Rad ${n + 1} (${name}): priset kunde inte läsas.`)
    if (first!.some((c) => c.kind === 'amount') && a === null) issue(`Rad ${n + 1} (${name}): beloppet kunde inte läsas.`)
    let kg = net ? readNumber(net, dec) : null
    if (net && foreign(net, colLabel('netWeight', r.cols))) { issue(`Rad ${n + 1} (${name}): vikten anges inte i kilo (${net}${/[a-z]/i.test(net) ? '' : `, ${colLabel('netWeight', r.cols)}`}).`); kg = null }
    else if (first!.some((c) => c.kind === 'netWeight') && kg === null) issue(`Rad ${n + 1} (${name}): nettovikten kunde inte läsas.`)
    if (!description) description = r.detail.join(' ').trim()
    if (/\s/.test(article)) spaced.push(`${article} (rad ${n + 1})`)
    if (!hs && /\b\d{4}[ .]\d{2}\b/.test(description)) issue(`Rad ${n + 1} (${name}): varubeskrivningen verkar innehålla varukoden. Kontrollera raden.`)
    if (/\d/.test(origin)) issue(`Rad ${n + 1} (${name}): ursprunget är läst som ${origin}. Kontrollera det.`)
    res.lines.push({
      article, description: description.replace(/\s+/g, ' ').slice(0, 220), hsCode: hs, origin: origin.trim(),
      quantity: q === null ? '' : `${keep((v.quantity ?? '').replace(/[a-zåäö]+\.?\s*$/i, '').trim(), q)} ${unit || 'pcs'}`,
      unitPrice: u === null ? '' : keep(v.unitPrice!, u), netWeight: kg === null ? '' : `${keep(net.replace(/\s*kgs?\.?$/i, ''), kg)} kg`, amount: a === null ? '' : keep(v.amount!, a),
    })
  })
  if (spaced.length) issue(`Artikelnumret innehåller mellanslag och kan ha fått med text från kolumnen bredvid: ${spaced.slice(0, 5).join(', ')}${spaced.length > 5 ? ` och ${spaced.length - 5} till` : ''}.`)
  for (const [k, sv] of [['hsCode', 'varukod'], ['origin', 'ursprungsland']] as const) { const miss = res.lines.flatMap((l, n) => (l[k] ? [] : [n + 1])); if (miss.length && miss.length < res.lines.length) issue(`Rad ${miss.join(', ')} saknar ${sv}, som de andra raderna har.`) }

  // Avstämning: stämmer ingen summa i dokumentet mot raderna går det inte att utesluta att en rad har missats
  const read = (t?: string) => (t ? readNumber(t, dec) : null)
  const last = totals.filter((t) => !t.sub).length ? totals.filter((t) => !t.sub) : totals
  for (const k of ['quantity', 'netWeight', 'grossWeight', 'packages', 'amount'] as const) {
    // Den sista summan är dokumentets slutsumma. Den gäller även när en tidigare summa stämmer bättre med raderna.
    // Enheten kan stå vid talet, i summans egen etikett eller i kolumnens rubrik, i den ordningen
    const wrong = (t: (typeof last)[number]) => {
      if (k === 'quantity') { const u = t.v[k]!.match(/\d\s*([a-zåäö]+)\.?\s*$/i)?.[1] ?? (totalKind(t.label) === 'quantity' ? t.label.match(/\(([a-zåäö]+)\.?\)/i)?.[1] : undefined) ?? t.label.match(/\b(?:doz(?:ens?)?|dz|dussin|gross(?!\s*w))\b/i)?.[0]; return !!u && !COUNTED.test(u) }
      return (k === 'netWeight' || k === 'grossWeight') && foreign(t.v[k]!, /\bkgs?\b|kilo/i.test(t.label) ? '' : foreign('', t.label) ? t.label : colLabel(k, t.cols))
    }
    const all = last.filter((t) => t.v[k] && isNum(t.v[k]!)), stated = all.filter((t) => !wrong(t)).at(-1)
    if (!stated) {
      const t = all.at(-1)
      if (t) issue(`Summan ${[t.label, t.v[k]].join(' ')} anges i en annan enhet än ${k === 'quantity' ? 'styck' : 'kilo'} och kan inte jämföras med raderna.`)
      continue
    }
    const t = stated.v[k]!, n = read(t)
    if (n !== null) res.stated[k] = keep(t, n)
  }
  // Frakt, moms och rabatt ingår i slutsumman när de står före den. Det avgörs av läget och aldrig av att räkningen råkar gå ihop.
  const end = last.filter((t) => t.v.amount && isNum(t.v.amount)).at(-1), until = end ? totals.indexOf(end) : Infinity
  const value = (c: { amount: string }) => { const n = read(c.amount.replace('-', '')); return n === null ? null : c.amount.includes('-') ? -n : n }
  const counted: typeof charges = []
  for (const c of charges) {
    const n = value(c)
    // Summan av avgifter av samma slag, som redan är lästa var för sig, räknas inte en gång till
    if (c.sum && n !== null) { const same = counted.filter((x) => covers(c.text, x.text)); if (same.length && near(same.reduce((s, x) => s + (value(x) ?? 0), 0), n)) continue }
    if (n === null || c.included) continue
    counted.push(c)
    if (c.after <= until) res.extra += n
    else if (end!.sub || !/\b(?:vat|moms)\b/i.test(c.text)) issue(`${c.text} (${c.amount}) står efter summan ${end!.v.amount} och är inte medräknad. Kontrollera totalbeloppet.`)
  }
  res.extra = Math.round(res.extra * 100) / 100
  // En tydlig slutsumma som går ihop visar hur avgiften ska läsas. Annars är den lika osäker som ett tvetydigt tal i en rad.
  const goods = res.lines.reduce((s, l) => s + (parseNumber(l.amount) ?? 0), 0), clear = end && !hazy(end.v.amount) && near(goods + res.extra, read(end.v.amount) ?? NaN)
  if (!clear) for (const c of counted) if (hazy(c.amount)) issue(`${c.text}: ${c.amount} kan läsas både som decimaltal och som tusental.`)
  for (const k of ['article', 'description', 'hsCode', 'origin', 'quantity', 'unitPrice', 'netWeight', 'amount'] as const) {
    const p = raws.find((r) => r.box[k])?.page, cs = raws.filter((r) => r.page === p).flatMap((r) => r.box[k] ?? [])
    if (p && cs.length) { const x = Math.min(...cs.map((c) => c.x)), y = Math.min(...cs.map((c) => c.y)); res.boxes[k] = { page: p, x, y, w: Math.max(...cs.map((c) => c.r)) - x, h: Math.max(...cs.map((c) => c.y + c.h)) - y } }
  }
  return res
}
