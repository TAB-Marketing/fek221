/**
 * Demon har ett fast "dagens datum" så att testdata, diagram och tidslinjer alltid hänger ihop,
 * oavsett vilken dag den visas. Klockslaget är datorns verkliga.
 */
export const DEMO_TODAY = '2026-12-22'

export const nowIso = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${DEMO_TODAY}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
export const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 86_400_000)
