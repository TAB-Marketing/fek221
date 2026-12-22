/**
 * Rullar fram ett element utan att röra sidans rot.
 * scrollIntoView rullar även roten, vilket flyttar sidhuvudet ur bild. Här rullas bara
 * innehållsytan och, om elementet ligger i en egen rullande ruta, den rutan.
 */
export function reveal(el: Element | null | undefined, block: 'start' | 'center' = 'start', behavior: ScrollBehavior = 'smooth', onlyIfHidden = false) {
  const main = typeof document === 'undefined' ? null : document.getElementById('innehall')
  if (!el || !main) return
  let a = el.getBoundingClientRect()
  let top = a.top
  for (let box = el.parentElement; box && box !== main; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowY)) continue
    const c = box.getBoundingClientRect()
    const want = top - c.top - Math.max(16, (c.height - a.height) / 2)
    const moved = Math.min(Math.max(want, -box.scrollTop), box.scrollHeight - box.clientHeight - box.scrollTop)
    if (Math.abs(moved) > 1) box.scrollTo({ top: box.scrollTop + moved, behavior })
    top -= moved
  }
  a = new DOMRect(a.left, top, a.width, a.height)
  const b = main.getBoundingClientRect()
  if (onlyIfHidden && a.top >= b.top && a.bottom <= b.bottom) return
  const offset = block === 'center' && a.height < b.height ? (b.height - a.height) / 2 : 16
  main.scrollTo({ top: Math.max(0, main.scrollTop + a.top - b.top - offset), behavior })
}
