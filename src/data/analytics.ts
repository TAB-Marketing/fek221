import { addDays, DEMO_TODAY } from '@/lib/date'
import { ROI_DEFAULT } from '@/engine/roi'
import { rng } from '@/lib/rng'

export interface Day { date: string; docs: number; errors: number; classifications: number; shipments: number }
/** Ett års simulerad dagsstatistik. Fler granskade dokument och en fallande felandel över tid. */
export function generateDays(): Day[] {
  const r = rng(5150)
  return Array.from({ length: 365 }, (_, i) => {
    const date = addDays(DEMO_TODAY, i - 364)
    const wd = new Date(`${date}T12:00:00Z`).getUTCDay()
    const work = wd === 0 || wd === 6 ? 0.12 : 1
    const month = Number(date.slice(5, 7))
    const season = 1 + 0.12 * Math.sin(((month - 3) / 12) * 2 * Math.PI) - (month === 7 ? 0.35 : 0)
    const t = i / 364
    const docs = Math.round((26 + 24 * t) * season * work * (0.85 + r.next() * 0.3))
    return {
      date, docs, errors: Math.round(docs * (0.122 - 0.062 * t) * (0.6 + r.next() * 0.8)),
      classifications: Math.round((11 + 13 * t) * season * work * (0.75 + r.next() * 0.5)), shipments: Math.round((5.4 + 3.6 * t) * season * work * (0.7 + r.next() * 0.6)),
    }
  })
}
/**
 * Antagen kontrolltid per försändelse i minuter, samma antagande som kalkylens grundfall.
 * Illustrativa värden som redovisas öppet i gränssnittet.
 */
export const TIME_MODEL = { before: ROI_DEFAULT.minutes, after: ROI_DEFAULT.minutesAfter }
export const savedHours = (d: Pick<Day, 'shipments'>) => (d.shipments * (TIME_MODEL.before - TIME_MODEL.after)) / 60

export const ERROR_TYPES = [
  { key: 'Vikt', share: 0.27 }, { key: 'Varubeskrivning', share: 0.23 }, { key: 'Ursprung', share: 0.18 }, { key: 'Kollin och antal', share: 0.17 }, { key: 'Varukod', share: 0.15 },
]
/** Historisk avvikelseandel per leverantör, procent av granskade dokument. Simulerade värden. */
export const SUPPLIER_ERRORS: { id: string; rate: number; volume: number }[] = [
  { id: 'S01', rate: 14.2, volume: 412 }, { id: 'S04', rate: 11.6, volume: 388 }, { id: 'S10', rate: 9.8, volume: 173 }, { id: 'S09', rate: 8.9, volume: 246 }, { id: 'S06', rate: 7.7, volume: 142 }, { id: 'S02', rate: 5.9, volume: 305 }, { id: 'S13', rate: 5.1, volume: 118 }, { id: 'S18', rate: 1.8, volume: 201 },
]
export const COUNTRY_ERRORS = [{ id: 'CN', rate: 9.9 }, { id: 'IN', rate: 8.7 }, { id: 'BD', rate: 8.9 }, { id: 'TR', rate: 5.4 }, { id: 'VN', rate: 5.2 }, { id: 'US', rate: 3.9 }, { id: 'GB', rate: 3.4 }]
