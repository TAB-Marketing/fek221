import { addDays, DEMO_TODAY } from '@/lib/date'
import { rng } from '@/lib/rng'
import { DEMO_SHIPMENT, buildDocs, requiredDocs, reviewDocuments, weightOf } from '@/engine/documents'
import { COUNTRIES, isEu } from './nomenclature'
import { CUSTOMERS, SUPPLIERS, USERS, party } from './parties'
import type { FindingCode, Mode, Product, Shipment, ShipmentStatus } from './types'

export const PORT: Record<string, string> = {
  CN: 'Shanghai', VN: 'Ho Chi Minh-staden', IN: 'Mumbai', BD: 'Chittagong', TR: 'Istanbul', TW: 'Kaohsiung', JP: 'Yokohama', US: 'New York', GB: 'Harwich', NO: 'Oslo', CH: 'Zürich', SE: 'Göteborg', DE: 'Hamburg', PL: 'Gdańsk', IT: 'Genua', PT: 'Porto', DK: 'Köpenhamn', FI: 'Helsingfors',
}
const FAR = ['CN', 'VN', 'IN', 'BD', 'TW', 'JP', 'US']
const TRANSIT: Record<Mode, [number, number]> = { Sjöfrakt: [32, 44], Flygfrakt: [2, 5], Vägtransport: [2, 7], Järnväg: [16, 22] }
export const modesFor = (from: string, to: string): Mode[] => (FAR.includes(from) || FAR.includes(to) ? ['Sjöfrakt', 'Sjöfrakt', 'Sjöfrakt', 'Flygfrakt', ...(from === 'CN' ? (['Järnväg'] as Mode[]) : [])] : ['Vägtransport'])

/** Försändelser med öppna avvikelser vid start. Summan är 23: sex kritiska i tre försändelser och 17 varningar. */
export const SEEDED: Record<string, FindingCode[]> = {
  'CP-2026-0812': ['NETTOVIKT', 'URSPRUNG', 'BESKRIVNING'], 'CP-2026-0829': ['KOLLIN', 'ANTAL'], 'CP-2026-0833': ['NETTOVIKT', 'KOLLIN', 'BELOPP'],
  'CP-2026-0790': ['SAKNAT_DOKUMENT'], 'CP-2026-0796': ['SAKNAT_DOKUMENT', 'BESKRIVNING'], 'CP-2026-0801': ['BESKRIVNING'], 'CP-2026-0805': ['SAKNAT_DOKUMENT'], 'CP-2026-0808': ['BELOPP'],
  'CP-2026-0815': ['SAKNAT_DOKUMENT'], 'CP-2026-0818': ['BESKRIVNING'], 'CP-2026-0822': ['SAKNAT_DOKUMENT', 'BELOPP'], 'CP-2026-0825': ['BESKRIVNING'], 'CP-2026-0838': ['SAKNAT_DOKUMENT'], 'CP-2026-0841': ['BELOPP'], 'CP-2026-0844': ['SAKNAT_DOKUMENT'], 'CP-2026-0850': ['BESKRIVNING'],
}
export const ACTIVE_COUNT = 284
const FIRST = 460, LAST = 871 // 412 försändelser, varav 284 aktiva

export function generateShipments(products: Product[]): Shipment[] {
  const r = rng(847)
  const usable = products.filter((p) => p.status === 'Verifierad' && p.origin && p.family !== 'led-arbetslampa')
  const bySupplier = new Map<string, Product[]>()
  for (const p of usable) bySupplier.set(p.supplierId, [...(bySupplier.get(p.supplierId) ?? []), p].slice(0, 400))
  const led = products.filter((p) => p.family === 'led-arbetslampa')
  const out: Shipment[] = []
  const delivered = LAST - FIRST + 1 - ACTIVE_COUNT
  for (let n = FIRST; n <= LAST; n++) {
    const id = `CP-2026-${String(n).padStart(4, '0')}`
    const idx = n - FIRST
    const inject = SEEDED[id] ?? []
    if (id === DEMO_SHIPMENT) { out.push(demoShipment(products[0])); continue }
    const isExport = !inject.length && r.next() < 0.22
    const supplier = isExport ? party('S01') : r.weighted(SUPPLIERS, (s) => (s.country === 'CN' ? 3 : 1))
    const pool = isExport ? usable : bySupplier.get(supplier.id) ?? usable
    const customer = isExport ? r.pick(CUSTOMERS.slice(5)) : CUSTOMERS[0]
    const count = inject.length ? 1 : r.int(1, 3)
    const lines = Array.from({ length: count }, () => { const p = r.pick(pool); return { productId: p.id, qty: Math.max(20, Math.round((p.weight > 8 ? r.int(40, 320) : p.weight > 1 ? r.int(150, 900) : r.int(600, 5000)) / 10) * 10) } })
    // Fyra pågående försändelser innehåller LED-arbetslampor och påverkas av regelscenariot
    if (!isExport && [856, 859, 862, 866].includes(n)) lines[0] = { productId: led[n % 12].id, qty: 400 }
    const unique = lines.filter((l, i) => lines.findIndex((x) => x.productId === l.productId) === i)
    const ps = unique.map((l) => products[Number(l.productId.slice(1)) - 1])
    const from = isExport ? 'SE' : supplier.country, to = isExport ? customer.country : 'SE'
    const mode = r.pick(modesFor(from, to))
    const transit = r.int(...TRANSIT[mode])
    let status: ShipmentStatus
    let etd: string
    if (idx < delivered) { status = 'Levererad'; etd = addDays(DEMO_TODAY, -transit - 3 - Math.round((delivered - idx) * 1.6)) }
    else {
      const roll = (n * 7) % 20
      status = inject.length ? 'Pågående granskning' : n > 866 ? 'Utkast' : roll < 7 ? 'Under transport' : roll < 11 ? 'Godkänd internt' : roll < 14 ? 'Klar för intern granskning' : 'Pågående granskning'
      etd = status === 'Under transport' ? addDays(DEMO_TODAY, -r.int(1, Math.max(1, transit - 1))) : addDays(DEMO_TODAY, r.int(3, 40))
    }
    const value = Math.round(unique.reduce((s, l, i) => s + l.qty * ps[i].price * 0.62, 0) / 100) * 100
    const weight = unique.reduce((s, l, i) => s + l.qty * ps[i].weight, 0)
    const s: Shipment = {
      id, direction: isExport ? 'Export' : 'Import', unit: n % 3 ? 'Göteborg' : 'Stockholm', supplierId: isExport ? 'K00' : supplier.id, customerId: isExport ? customer.id : 'K00', from, to, fromPlace: PORT[from], toPlace: to === 'SE' && mode === 'Flygfrakt' ? 'Landvetter' : PORT[to],
      mode, etd, eta: addDays(etd, transit), lines: unique, value, incoterm: mode === 'Sjöfrakt' ? 'FOB' : 'DAP', freight: Math.round((mode === 'Flygfrakt' ? weight * 38 : mode === 'Vägtransport' ? 4200 + weight * 1.4 : 14500 + weight * 1.9) / 100) * 100,
      packages: Math.max(2, Math.ceil(weight / 260)), status, ownerId: USERS[[2, 4, 1][n % 3]].id, findings: [], reviewed: status !== 'Utkast', runs: [], inject,
    }
    if (inject.length) {
      const res = reviewDocuments({ docs: buildDocs(s, ps), products: ps, required: requiredDocs(s), expectedNet: weightOf(s, ps), expected: s.lines.map((l, i) => ({ sku: ps[i].sku, qty: l.qty })) })
      s.findings = res.findings
      s.status = statusFromFindings(s)
      s.runs = [{ at: `${addDays(DEMO_TODAY, -(n % 5) - 1)}T10:${String(n % 60).padStart(2, '0')}:00`, user: 'Automatisk kontroll', checks: res.checks.length, passed: res.checks.filter((c) => c.status === 'Godkänd').length, findings: res.findings.length, label: 'Första kontroll' }]
    } else if (s.reviewed) s.runs = [{ at: `${addDays(etd, -4) > DEMO_TODAY ? addDays(DEMO_TODAY, -(n % 6)) : addDays(etd, -4)}T09:${String(n % 60).padStart(2, '0')}:00`, user: 'Automatisk kontroll', checks: 19, passed: 19, findings: 0, label: 'Första kontroll' }]
    out.push(s)
  }
  return out
}

export function demoShipment(chair: Product): Shipment {
  return {
    id: DEMO_SHIPMENT, direction: 'Import', unit: 'Göteborg', supplierId: 'S01', customerId: 'K00', from: 'CN', to: 'SE', fromPlace: 'Shanghai', toPlace: 'Göteborg', mode: 'Sjöfrakt', etd: '2027-01-04', eta: '2027-02-11',
    lines: [{ productId: chair.id, qty: 500 }], value: 222_300, incoterm: 'FOB', freight: 31_500, packages: 25, status: 'Väntar på dokument', ownerId: 'U3', findings: [], reviewed: false, runs: [], inject: ['NETTOVIKT', 'KOLLIN', 'URSPRUNG', 'KLASSIFICERING', 'BESKRIVNING'],
  }
}

/** Dokumentkontrollen styr status. Redan godkända eller avgångna försändelser backas bara av en ny kontroll. */
export function statusFromFindings(s: Shipment): ShipmentStatus {
  const open = s.findings.filter((f) => f.state !== 'Åtgärdad')
  if (open.some((f) => f.severity === 'Kritiskt fel')) return 'Kräver åtgärd'
  if (open.some((f) => f.code === 'SAKNAT_DOKUMENT')) return 'Väntar på dokument'
  if (open.length) return 'Pågående granskning'
  return 'Klar för intern granskning'
}
export const isActive = (s: Shipment) => s.status !== 'Levererad'

/** Transparent poängmodell för simulerad förseningsrisk, 0–100. Varje faktor visas i gränssnittet. */
export function riskFactors(s: Shipment): { label: string; points: number }[] {
  const open = s.findings.filter((f) => f.state !== 'Åtgärdad')
  const crit = open.filter((f) => f.severity === 'Kritiskt fel').length
  const miss = open.filter((f) => f.code === 'SAKNAT_DOKUMENT').length
  const warn = open.length - crit - miss
  const out = [{ label: 'Grundrisk', points: 4 }]
  if (crit) out.push({ label: `${crit} kritiska fel`, points: 28 + 12 * (crit - 1) })
  if (miss) out.push({ label: `${miss} saknade dokument`, points: 18 * miss })
  if (warn > 0) out.push({ label: `${warn} varningar`, points: 9 * warn })
  if (!s.reviewed) out.push({ label: 'Ännu inte granskad', points: 14 })
  if (s.recheck) out.push({ label: 'Produktdata har ändrats', points: 12 })
  if (!isEu(s.from) || !isEu(s.to)) out.push({ label: 'Handel med land utanför EU', points: 6 })
  if (s.mode === 'Sjöfrakt') out.push({ label: 'Sjöfrakt med lång ledtid', points: 4 })
  return out
}
export const riskScore = (s: Shipment) => Math.min(96, riskFactors(s).reduce((a, f) => a + f.points, 0))
export const riskLevel = (s: Shipment) => { const x = riskScore(s); return x >= 45 ? 'Hög' as const : x >= 25 ? 'Medel' as const : 'Låg' as const }
export const placeCountry = (c: string) => COUNTRIES[c]?.name ?? c
