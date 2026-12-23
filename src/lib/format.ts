import { DEMO_TODAY, daysBetween } from './date'

const nf0 = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const num = (n: number) => nf0.format(Math.round(n))
export const num1 = (n: number) => nf1.format(n)
export const pct = (n: number, digits = 1) =>
  `${new Intl.NumberFormat('sv-SE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)} %`

export type Currency = 'SEK' | 'EUR' | 'USD'
/** Fasta demokurser, inte marknadskurser. */
export const RATES: Record<Currency, number> = { SEK: 1, EUR: 11, USD: 9.5 }
let displayCurrency: Currency = 'SEK'
export const setDisplayCurrency = (c: Currency) => { displayCurrency = c }
export const money = (sek: number, currency: Currency = displayCurrency) =>
  `${nf0.format(Math.round(sek / RATES[currency]))} ${currency === 'SEK' ? 'kr' : currency}`

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
export const date = (iso?: string | null) => {
  if (!iso) return '–'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
export const shortDate = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`
export const dateTime = (iso: string) => `${date(iso)} ${iso.slice(11, 16)}`
export const relative = (iso: string) => {
  const d = daysBetween(iso, DEMO_TODAY)
  if (d === 0) return `I dag ${iso.slice(11, 16)}`.trim()
  if (d === 1) return `I går ${iso.slice(11, 16)}`.trim()
  if (d > 1 && d < 7) return `${d} dagar sedan`
  if (d < 0) return d === -1 ? 'I morgon' : `Om ${-d} dagar`
  return date(iso)
}
/** 9401390000 → 9401 39 00 00 */
export const code = (c?: string | null) => {
  if (!c) return '–'
  const s = c.replace(/\s/g, '')
  return [s.slice(0, 4), s.slice(4, 6), s.slice(6, 8), s.slice(8, 10)].filter(Boolean).join(' ')
}
export const duty = (d: number | null | undefined) => (d === null || d === undefined ? 'Kontrolleras' : d === 0 ? '0 %' : pct(d))
export const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')
/** Tolkar "6 200 kg", "6.200,5 kg" och "23,400.00 USD" till tal. */
export const parseNumber = (s?: string | null): number | null => {
  if (!s) return null
  let t = s.replace(/[^\d.,-]/g, '')
  if (!t) return null
  const lastC = t.lastIndexOf(','), lastD = t.lastIndexOf('.')
  if (lastC > -1 && lastD > -1) t = lastC > lastD ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (lastC > -1) t = /,\d{3}$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.')
  else if (/\.\d{3}$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/**
 * Tal som en människa skriver i ett formulär. Mellanslag är tusentalsavgränsare och ett ensamt
 * komma eller en ensam punkt är alltid decimaltecken, så 1.234 är 1,234 och aldrig 1 234.
 */
export const formNumber = (s?: string | null): number | null => {
  if (!s) return null
  let t = s.replace(/[^\d.,-]/g, '')
  if (!/\d/.test(t)) return null
  const lastC = t.lastIndexOf(','), lastD = t.lastIndexOf('.')
  if (lastC > -1 && lastD > -1) t = lastC > lastD ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if ((t.match(/[.,]/g) ?? []).length > 1) t = t.replace(/[.,]/g, '')
  else t = t.replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
