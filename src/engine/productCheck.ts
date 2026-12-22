import { DEMO_TODAY, daysBetween } from '@/lib/date'
import { kn8, tariff } from '@/data/nomenclature'
import { FAMILY, REASONS } from '@/data/products'
import type { Product, ProductStatus } from '@/data/types'

export interface ProductCheckResult { status: ProductStatus; reason: string; suggested: string | null }

/**
 * Regelkontroll av en registerpost. Ren funktion: samma post ger alltid samma resultat.
 * `trustApproved` betyder att en kod som en människa redan godkänt inte ifrågasätts. Vid import är den alltid falsk.
 * Används vid ERP-import, "Analysera hela produktregistret" och när en produkt ändras.
 */
export function checkProduct(p: Product, trustApproved = true): ProductCheckResult {
  const expected = FAMILY.get(p.family)?.code ?? null
  if (!p.code) return { status: 'Saknar varukod', reason: REASONS.missing, suggested: p.suggested ?? null }
  if (tariff(p.code)?.retired) return { status: 'Inaktuell varukod', reason: REASONS.retired, suggested: p.suggested ?? expected }
  if (p.regulationId && p.suggested && p.suggested !== p.code) return { status: 'Inaktuell varukod', reason: p.reason, suggested: p.suggested }
  if (!p.material) return { status: 'Väntar på komplettering', reason: REASONS.material, suggested: null }
  if (!p.origin) return { status: 'Väntar på komplettering', reason: REASONS.origin, suggested: null }
  if (!/^\d{8}(\d{2})?$/.test(p.code)) return { status: 'Möjlig felklassificering', reason: 'Varukoden har fel antal siffror', suggested: expected }
  if (!(trustApproved && p.status === 'Verifierad') && expected && kn8(p.code) !== kn8(expected)) return { status: 'Möjlig felklassificering', reason: REASONS.mismatch, suggested: expected }
  if (daysBetween(p.lastChecked, DEMO_TODAY) > 365) return { status: 'Behöver granskas', reason: REASONS.old, suggested: p.suggested }
  if (trustApproved && p.status === 'Behöver granskas') return { status: p.status, reason: p.reason, suggested: p.suggested }
  return { status: 'Verifierad', reason: trustApproved ? REASONS.verified : 'Kod från ERP, klarade den automatiska regelkontrollen', suggested: null }
}
/** Förslag för poster utan kod eller med avvikande kod. Kräver att materialet är känt. */
export const suggestFor = (p: Product): string | null => (p.material ? p.suggested ?? FAMILY.get(p.family)?.code ?? null : null)
