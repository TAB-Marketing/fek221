export interface RoiInput { shipments: number; minutes: number; hourly: number; errorRate: number; errorCost: number; timeSaving: number; errorReduction: number; fee: number; setup: number }
export const ROI_DEFAULT: RoiInput = { shipments: 140, minutes: 150, hourly: 420, errorRate: 8, errorCost: 3500, timeSaving: 45, errorReduction: 50, fee: 24_900, setup: 150_000 }
export const ROI_PRESETS: { id: string; label: string; patch: Partial<RoiInput> }[] = [
  { id: 'low', label: 'Försiktigt', patch: { timeSaving: 25, errorReduction: 25 } },
  { id: 'base', label: 'Grundfall', patch: { timeSaving: ROI_DEFAULT.timeSaving, errorReduction: ROI_DEFAULT.errorReduction } },
  { id: 'high', label: 'Optimistiskt', patch: { timeSaving: 65, errorReduction: 70 } },
]
export function roi(i: RoiInput) {
  const hoursBefore = (i.shipments * i.minutes) / 60
  const hours = hoursBefore * (i.timeSaving / 100)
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
    /** Lägsta tidsbesparing i procent där lösningen betalar sin månadskostnad. */
    breakEven: hoursBefore * i.hourly > 0 ? Math.max(0, ((i.fee - errors) / (hoursBefore * i.hourly)) * 100) : null,
  }
}
