export interface RoiInput { shipments: number; minutes: number; hourly: number; errorRate: number; errorCost: number; minutesAfter: number; errorReduction: number; fee: number; setup: number }
/**
 * Grundfallet i FEK221-rapporten, planen Business. Värdena är illustrativa antaganden och inte uppmätta.
 * 200 försändelser per månad, 15 minuter före och 5 minuter efter, 400 kr per timme, 2 995 kr per månad.
 * Inga undvikna felkostnader och ingen införandekostnad ingår.
 */
export const ROI_DEFAULT: RoiInput = { shipments: 200, minutes: 15, minutesAfter: 5, hourly: 400, errorRate: 0, errorCost: 0, errorReduction: 0, fee: 2_995, setup: 0 }
export const PLANS = [
  { id: 'Bas', name: 'Starter', fee: 995, features: ['2 000 produkter', '40 försändelser per månad', 'Klassificering och dokumentgranskning'] },
  { id: 'Tillväxt', name: 'Business', fee: 2_995, features: ['20 000 produkter', '200 försändelser per månad', 'ERP-integration och regelbevakning'] },
  { id: 'Företag', name: 'Enterprise', fee: 9_995, features: ['Obegränsat antal produkter', 'Egna regler och roller', 'Avtalad servicenivå'] },
] as const
export const ROI_PRESETS: { id: string; label: string; patch: Partial<RoiInput> }[] = [
  { id: 'low', label: 'Försiktigt', patch: { minutesAfter: 10 } },
  { id: 'base', label: 'Grundfall', patch: { minutesAfter: ROI_DEFAULT.minutesAfter } },
  { id: 'high', label: 'Optimistiskt', patch: { minutesAfter: 3 } },
]
export function roi(i: RoiInput) {
  const hoursBefore = (i.shipments * i.minutes) / 60
  /** Negativt när kontrollen tar längre tid med ClearPort. Då räknas merkostnaden in. */
  const saved = i.minutes - i.minutesAfter
  const hours = (i.shipments * saved) / 60
  const admin = hours * i.hourly
  const errorsBefore = i.shipments * (i.errorRate / 100)
  const errorsAvoided = errorsBefore * (i.errorReduction / 100)
  const errors = errorsAvoided * i.errorCost
  const net = admin + errors - i.fee
  const year = net * 12
  const cost = i.fee * 12
  return {
    hoursBefore, hours, admin, errorsBefore, errorsAvoided, errors, net, year,
    /** Löpande ROI: årlig nettobesparing delat med årlig licenskostnad. */
    roi: cost > 0 ? (year / cost) * 100 : null,
    /** Första årets ROI, inklusive engångskostnaden för införande. */
    roiFirst: cost + i.setup > 0 ? ((year - i.setup) / (cost + i.setup)) * 100 : null,
    payback: net > 0 ? i.setup / net : null,
    saved,
    /** Antal sparade minuter per försändelse som krävs för att täcka månadskostnaden. */
    breakEven: i.shipments * i.hourly > 0 ? Math.max(0, ((i.fee - errors) * 60) / (i.shipments * i.hourly)) : null,
  }
}
