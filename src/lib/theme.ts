import { useSyncExternalStore } from 'react'

/** Utseendet sparas för sig och berörs inte av Återställ demo. */
export type Theme = 'mork' | 'ljus'
const KEY = 'clearport-tema', subs = new Set<() => void>()
const read = (): Theme => { try { return localStorage.getItem(KEY) === 'ljus' ? 'ljus' : 'mork' } catch { return 'mork' } }
let current: Theme = typeof document === 'undefined' ? 'mork' : read()
const apply = () => { if (typeof document !== 'undefined') document.documentElement.dataset.theme = current }
apply()
export function setTheme(t: Theme) {
  current = t; apply()
  try { localStorage.setItem(KEY, t) } catch { /* privat läge: valet gäller tills sidan stängs */ }
  subs.forEach((f) => f())
}
export const useTheme = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => current)
