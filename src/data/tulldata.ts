import raw from './tulldata.json'
import { DEMO_TODAY } from '@/lib/date'

/**
 * Officiell tulldata ur EU-kommissionens TARIC-filer, inläst med `npm run tulldata` och sparad i tulldata.json.
 * Filen följer med i bygget, så källa och datum visas även utan internet.
 * Ingenting här gissas: saknas underlag blir statusen `unverified` eller `missing`.
 */
export interface TaricSource { name: string; url: string; file: string; fileDate: string | null; imported: string; nomenclature: { file: string; fileDate: string | null } | null }
/** Varukod, första och sista giltighetsdag, ursprung, åtgärdstyp, tullsats som den står i filen, rättsakt och tilläggskod. */
export type Measure = [code: string, start: string, end: string | null, origin: string, type: string, duty: string, legal: string, extra: string]
export interface TariffData { source: TaricSource | null; measures: Measure[]; codes: Record<string, { start: string; end: string | null; text: string }[]> }

export type Rate =
  | { status: 'official'; duty: number | null; text: string; legal: string; start: string; end: string | null }
  | { status: 'varies'; duty: null; text: string }
  | { status: 'missing' | 'unverified' | 'simulated'; duty: null }

export const TARIFF_DATA = raw as unknown as TariffData
/** Åtgärdstyper som läses in. 103 är den vanliga tullen mot länder utan avtal. */
export const MEASURE_TYPES: Record<string, string> = {
  '103': 'Tull mot tredjeland', '106': 'Tull inom tullunionen', '142': 'Förmånstull', '145': 'Förmånstull vid särskild användning', '551': 'Preliminär antidumpningstull', '552': 'Slutlig antidumpningstull', '553': 'Preliminär utjämningstull', '554': 'Slutlig utjämningstull', '695': 'Tilläggstull', '696': 'Tilläggstull, skyddsåtgärd',
}
export const ALL_COUNTRIES = '1011'
const inForce = (start: string, end: string | null, on: string) => start <= on && (!end || end >= on)

/** En åtgärd på en kortare kod gäller alla koder under den. Ett KN-nummer kan också ha åtgärder på sina TARIC-nummer. */
export const covers = (measure: string, code: string) => {
  const stem = measure.replace(/(00)+$/, '')
  return code.startsWith(stem) || (code.length === 8 && measure.startsWith(code))
}
export const percent = (s: string): number | null => { const m = s.trim().match(/^(\d+(?:[.,]\d+)?)\s*%$/); return m ? Number(m[1].replace(',', '.')) : null }
export const dutyText = (s: string) => { const n = percent(s); return n === null ? s.trim() : `${String(n).replace('.', ',')} %` }

export function rateFor(code: string, on = DEMO_TODAY, data = TARIFF_DATA): Rate {
  if (!data.source) return { status: 'unverified', duty: null }
  const hits = data.measures.filter((m) => m[4] === '103' && m[3] === ALL_COUNTRIES && inForce(m[1], m[2], on) && covers(m[0], code))
  if (!hits.length) return { status: 'missing', duty: null }
  const texts = [...new Set(hits.map((m) => dutyText(m[5])))]
  if (texts.length > 1) return { status: 'varies', duty: null, text: texts.join(' eller ') }
  const [, start, end, , , duty, legal] = hits[0]
  return { status: 'official', duty: percent(duty), text: texts[0], legal, start, end }
}
export interface OriginMeasure { type: string; label: string; text: string; legal: string; codes: string[] }
/** Förmåner och tilläggstullar som gäller just ursprungslandet. Åtgärder för landgrupper ingår inte, eftersom filen inte anger vilka länder som ingår. */
export function originMeasures(code: string, origin: string | null, on = DEMO_TODAY, data = TARIFF_DATA): OriginMeasure[] {
  if (!data.source || !origin) return []
  const hits = data.measures.filter((m) => m[4] !== '103' && m[3] === origin && inForce(m[1], m[2], on) && covers(m[0], code))
  return [...new Set(hits.map((m) => m[4]))].sort().map((type) => {
    const xs = hits.filter((m) => m[4] === type), texts = [...new Set(xs.map((m) => dutyText(m[5])))]
    return { type, label: MEASURE_TYPES[type], text: texts.length === 1 ? (texts[0].startsWith('Cond') ? 'villkorad sats, se rättsakten' : texts[0]) : `${texts.length} olika satser, beror på tillverkare eller TARIC-nummer`, legal: [...new Set(xs.map((m) => m[6]))].join(', '), codes: [...new Set(xs.map((m) => m[0]))].filter((c) => code.length === 8 && c.startsWith(code) && !c.endsWith('00')) }
  })
}
/** Finns koden i den officiella nomenklaturen det här datumet? `null` när det inte är kontrollerat, alltså när filen eller koden inte är inläst. */
export function codeExists(code: string, on = DEMO_TODAY, data = TARIFF_DATA): boolean | null {
  if (!data.source?.nomenclature) return null
  const read = Object.entries(data.codes).filter(([c]) => c.startsWith(code.slice(0, 8)))
  if (!read.length) return null
  // Ett KN-nummer finns om det självt eller något av dess TARIC-nummer gäller
  return read.some(([c, xs]) => (code.length === 8 || c === code) && xs.some((x) => inForce(x.start, x.end, on)))
}
