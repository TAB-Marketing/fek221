import { Armchair, Backpack, Box, Dumbbell, HardHat, Headphones, Laptop, Lightbulb, type LucideIcon, NotebookPen, Package, Shirt, Footprints, UtensilsCrossed, Wrench } from 'lucide-react'
import type { Product } from '@/data/types'
import { cls, code } from '@/lib/format'
import { tariff } from '@/data/nomenclature'

const files = import.meta.glob<string>('@/assets/products/*.webp', { eager: true, import: 'default', query: '?url' })
const url = (n: string) => Object.entries(files).find(([k]) => k.endsWith(`/${n}.webp`))?.[1]
/** Bildnamn i registret översätts till fil. Uppladdade bilder är redan en adress. */
export const imageUrl = (name?: string, thumb = false) => (!name ? undefined : /^(blob:|data:)/.test(name) ? name : url(thumb ? `${name}-thumb` : name))

const ICON: Record<string, LucideIcon> = { Kontorsmöbler: Armchair, Kläder: Shirt, Belysning: Lightbulb, 'Stegar och ställningar': Box, 'IT-utrustning': Laptop, 'Ljud och bild': Headphones, Skor: Footprints, 'Hem och kök': UtensilsCrossed, 'Personlig skyddsutrustning': HardHat, Verktyg: Wrench, Kontorsmaterial: NotebookPen, Emballage: Package, Väskor: Backpack, 'Sport och fritid': Dumbbell }
export function Thumb({ p, size = 36 }: { p: Pick<Product, 'image' | 'category' | 'name'>; size?: number }) {
  const src = imageUrl(p.image, size <= 56)
  const I = ICON[p.category] ?? Package
  return <span style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-canvas text-ink-3">{src ? <img src={src} alt="" width={size} height={size} className="size-full object-cover" /> : <I size={size * 0.45} strokeWidth={1.6} aria-hidden />}</span>
}
export function Code({ c, className }: { c?: string | null; className?: string }) {
  const sim = tariff(c)?.simulated
  return <span className={cls('tnum whitespace-nowrap', className)}>{code(c)}{sim && <span className="ml-1.5 rounded bg-warn-bg px-1 py-px align-middle text-[10px] font-semibold text-warn" title="Påhittat nummer för demoscenariot">SIMULERAD</span>}</span>
}
