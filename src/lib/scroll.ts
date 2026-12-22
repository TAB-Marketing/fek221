/**
 * Rullar fram ett element i innehållsytan och bara där.
 * scrollIntoView rullar även sidans rot, vilket flyttar sidhuvudet ur bild.
 */
export function reveal(el: Element | null | undefined, block: 'start' | 'center' = 'start', behavior: ScrollBehavior = 'smooth', onlyIfHidden = false) {
  const main = typeof document === 'undefined' ? null : document.getElementById('innehall')
  if (!el || !main) return
  const a = el.getBoundingClientRect(), b = main.getBoundingClientRect()
  if (onlyIfHidden && a.top >= b.top && a.bottom <= b.bottom) return
  const offset = block === 'center' && a.height < b.height ? (b.height - a.height) / 2 : 16
  main.scrollTo({ top: Math.max(0, main.scrollTop + a.top - b.top - offset), behavior })
}
