export interface RoiInput { shipments: number; minutes: number; hourly: number; errorRate: number; errorCost: number; timeSaving: number; errorReduction: number; fee: number; setup: number }
export const ROI_DEFAULT: RoiInput = { shipments: 200, minutes: 15, hourly: 400, errorRate: 0, errorCost: 0, timeSaving: 100 * 10 / 15, errorReduction: 0, fee: 2_995, setup: 0 }
export const ROI_PRESETS: { id: string; label: string; patch: Partial<RoiInput> }[] = [
  { id: 'low', label: 'Försiktigt', patch: { timeSaving: 25, errorReduction: 25 } },
  { id: 'base', label: 'Grundfall', patch: { timeSaving: ROI_DEFAULT.timeSaving, errorReduction: ROI_DEFAULT.errorReduction } },
  { id: 'high', label: 'Optimistiskt', patch: { timeSaving: 80, errorReduction: 70 } },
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
