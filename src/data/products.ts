import { addDays, DEMO_TODAY } from '@/lib/date'
import { rng } from '@/lib/rng'
import { tariff } from './nomenclature'
import type { Product, ProductStatus } from './types'

export interface Family {
  id: string; name: string; category: string; prefix: string; code: string; alt: string[]
  materials: string[]; usage: string; suppliers: string[]; weight: [number, number]; price: [number, number]; share: number; image?: string
}
const f = (id: string, name: string, category: string, prefix: string, code: string, alt: string[], materials: string[], usage: string, suppliers: string[], weight: [number, number], price: [number, number], share = 1, image?: string): Family =>
  ({ id, name, category, prefix, code, alt, materials, usage, suppliers, weight, price, share, image })

export const FAMILIES: Family[] = [
  f('kontorsstol', 'Kontorsstol', 'Kontorsmöbler', 'KS', '94013900', ['94017100'], ['Stål och textil', 'Aluminium och nät', 'Stål och konstläder'], 'Kontor', ['S01', 'S18'], [9, 17], [480, 2400], 1.3, 'kontorsstol'),
  f('konferensstol', 'Konferensstol', 'Kontorsmöbler', 'KF', '94017100', ['94017900'], ['Stål och textil', 'Stål och plast'], 'Mötesrum', ['S01', 'S19'], [5, 9], [290, 1300], 1),
  f('skrivbord', 'Höj- och sänkbart skrivbord', 'Kontorsmöbler', 'SB', '94031051', ['94033011'], ['Stålstativ, skiva av spånskiva', 'Stålstativ, skiva av ekfaner'], 'Kontor', ['S01', 'S18'], [28, 44], [1900, 5200], .8, 'skrivbord'),
  f('forvaring', 'Förvaringsskåp', 'Kontorsmöbler', 'FS', '94031058', ['94032080'], ['Stålplåt'], 'Kontor', ['S18', 'S19'], [18, 42], [700, 2900], .9),
  f('tramobel', 'Hyllsystem', 'Kontorsmöbler', 'HS', '94036090', ['94032080'], ['Massiv furu', 'Ekfaner', 'MDF'], 'Inredning', ['S07', 'S19'], [8, 30], [320, 2100], .9),
  f('tshirt', 'T-shirt', 'Kläder', 'TS', '61091000', ['61099020'], ['100 % bomull', '95 % bomull, 5 % elastan'], 'Profilkläder', ['S09', 'S12', 'S21'], [.14, .24], [28, 95], 1.4),
  f('troja', 'Collegetröja', 'Kläder', 'CT', '61102091', ['61103091'], ['100 % bomull', '80 % bomull, 20 % polyester'], 'Profilkläder', ['S09', 'S12', 'S08'], [.35, .6], [85, 260], 1.1, 'bomullstroja'),
  f('skjorta', 'Skjorta', 'Kläder', 'SK', '62052000', ['61091000'], ['100 % bomull'], 'Profilkläder', ['S08', 'S12'], [.2, .32], [90, 310], .9),
  f('arbetsklader', 'Arbetsbyxa', 'Kläder', 'AB', '62113310', ['62052000'], ['65 % polyester, 35 % bomull'], 'Yrkeskläder', ['S17', 'S08'], [.5, .95], [180, 620], .9),
  f('handduk', 'Frottéhandduk', 'Hem och kök', 'HD', '63026000', ['63026000'], ['100 % bomull'], 'Hotell och hem', ['S12', 'S21'], [.25, .7], [35, 160], .8),
  f('led-panel', 'LED-panel', 'Belysning', 'LP', '94054231', ['94054239'], ['Polykarbonat', 'Akrylplast'], 'Kontorsbelysning', ['S02'], [1.1, 3.4], [140, 690], 1),
  f('bordslampa', 'LED-bordslampa', 'Belysning', 'BL', '94052190', ['94052140'], ['Aluminium', 'Stål'], 'Kontor', ['S02', 'S04'], [.8, 2.2], [120, 540], .9),
  f('led-arbetslampa', 'LED-arbetslampa', 'Belysning', 'LA', '94054239', ['94054231'], ['Pressgjutet aluminium', 'Stål och aluminium'], 'Bygg och verkstad', ['S02'], [1.2, 4.8], [190, 890], 0, 'led'),
  f('stege', 'Trappstege', 'Stegar och ställningar', 'ST', '76169990', ['73269030'], ['Aluminium'], 'Bygg och lager', ['S06'], [3, 11], [260, 1400], .7, 'stege'),
  f('laptop', 'Bärbar dator', 'IT-utrustning', 'BD', '84713000', ['84714100'], ['Aluminium', 'Magnesiumlegering'], 'Kontor', ['S14', 'S03'], [1.1, 2.3], [4900, 16900], .7, 'laptop'),
  f('skarm', 'Bildskärm', 'IT-utrustning', 'BS', '85285210', ['84716070'], ['Plast och glas'], 'Kontor', ['S14', 'S03'], [3.2, 7.8], [990, 4900], .8),
  f('tangentbord', 'Tangentbord', 'IT-utrustning', 'TB', '84716060', ['84716070'], ['ABS-plast'], 'Kontor', ['S14', 'S03'], [.4, 1.1], [90, 790], .9),
  f('mus', 'Trådlös mus', 'IT-utrustning', 'MU', '84716070', ['84716060'], ['ABS-plast'], 'Kontor', ['S14', 'S03'], [.07, .13], [60, 490], .9),
  f('horlurar', 'Trådlösa hörlurar', 'Ljud och bild', 'HL', '85183000', ['85176200'], ['Plast och aluminium'], 'Kontor och fritid', ['S03'], [.18, .34], [190, 1900], .9, 'horlurar'),
  f('skor', 'Lågsko i skinn', 'Skor', 'LS', '64039996', ['64035995'], ['Kalvskinn, gummisula', 'Nötläder, gummisula'], 'Profilkläder', ['S10', 'S20'], [.7, 1.2], [290, 1300], .8, 'skor'),
  f('termos', 'Termosflaska', 'Hem och kök', 'TF', '96170000', ['73239300'], ['Rostfritt stål, vakuumisolerad'], 'Profilprodukter', ['S05'], [.25, .6], [55, 240], .9),
  f('vattenflaska', 'Rostfri vattenflaska', 'Hem och kök', 'VF', '73239300', ['96170000'], ['Rostfritt stål, enkelvägg'], 'Profilprodukter', ['S05'], [.15, .35], [32, 140], .9, 'flaska'),
  f('porslin', 'Porslinsmugg', 'Hem och kök', 'PM', '69111000', ['69111000'], ['Porslin'], 'Profilprodukter', ['S13'], [.28, .45], [18, 85], 1),
  f('handske', 'Skyddshandske', 'Personlig skyddsutrustning', 'SH', '61161020', ['61161080'], ['Trikå av polyester, nitrilbelagd', 'Trikå av polyester, latexbelagd'], 'Bygg och verkstad', ['S11'], [.04, .11], [12, 75], 1.2, 'handskar'),
  f('hjalm', 'Skyddshjälm', 'Personlig skyddsutrustning', 'HJ', '65061010', ['65061010'], ['ABS-plast'], 'Bygg', ['S11', 'S17'], [.32, .5], [95, 420], .7),
  f('glasogon', 'Skyddsglasögon', 'Personlig skyddsutrustning', 'SG', '90049010', ['90049010'], ['Polykarbonat'], 'Bygg och verkstad', ['S11'], [.03, .07], [22, 130], .8),
  f('tang', 'Kombinationstång', 'Verktyg', 'KT', '82032000', ['82041100'], ['Kromvanadinstål'], 'Bygg och verkstad', ['S15', 'S22'], [.18, .42], [60, 390], .9),
  f('nyckel', 'Blocknyckel', 'Verktyg', 'BN', '82041100', ['82032000'], ['Kromvanadinstål'], 'Bygg och verkstad', ['S15', 'S22'], [.05, .5], [25, 210], 1),
  f('mejsel', 'Skruvmejsel', 'Verktyg', 'SM', '82054000', ['82032000'], ['Stål och plast'], 'Bygg och verkstad', ['S15'], [.06, .2], [22, 160], 1),
  f('borrmaskin', 'Borrskruvdragare', 'Verktyg', 'BR', '84672110', ['82054000'], ['Plast och stål'], 'Bygg och verkstad', ['S15', 'S06'], [1.1, 2.4], [590, 2900], .7),
  f('block', 'Anteckningsbok', 'Kontorsmaterial', 'AN', '48201030', ['48191000'], ['Papper och kartong'], 'Kontor', ['S04', 'S19'], [.12, .5], [9, 85], 1.1),
  f('penna', 'Kulspetspenna', 'Kontorsmaterial', 'PE', '96081010', ['39261000'], ['Plast och metall'], 'Kontor', ['S04'], [.008, .03], [2, 48], 1.2),
  f('brevkorg', 'Brevkorg', 'Kontorsmaterial', 'BK', '39261000', ['94032080'], ['Polystyren'], 'Kontor', ['S04'], [.2, .6], [18, 95], .8),
  f('kartong', 'Wellpapplåda', 'Emballage', 'WL', '48191000', ['48201030'], ['Wellpapp'], 'Lager', ['S19'], [.1, .9], [3, 32], .8),
  f('plastpase', 'Plastpåse', 'Emballage', 'PP', '39232100', ['39261000'], ['Polyeten'], 'Lager', ['S04'], [.01, .05], [1, 9], .7),
  f('ryggsack', 'Datorryggsäck', 'Väskor', 'RY', '42029291', ['42029291'], ['Polyester'], 'Kontor och resa', ['S04', 'S08'], [.6, 1.3], [120, 690], .9),
  f('gym', 'Träningsband', 'Sport och fritid', 'TR', '95069190', ['95069190'], ['Naturlatex', 'TPE'], 'Träning', ['S16', 'S04'], [.05, .6], [25, 190], .8),
]
export const FAMILY = new Map(FAMILIES.map((x) => [x.id, x]))
export const CATEGORIES = [...new Set(FAMILIES.map((x) => x.category))].sort((a, b) => a.localeCompare(b, 'sv'))
const SUPPLIER_COUNTRY: Record<string, string> = {
  S01: 'CN', S02: 'CN', S03: 'CN', S04: 'CN', S05: 'CN', S06: 'CN', S07: 'VN', S08: 'VN', S09: 'BD', S10: 'IN', S11: 'IN', S12: 'TR', S13: 'TR', S14: 'TW', S15: 'JP', S16: 'US', S17: 'GB', S18: 'DE', S19: 'PL', S20: 'IT', S21: 'PT', S22: 'NO',
}
const SERIES = ['Arvid', 'Bris', 'Core', 'Delta', 'Eken', 'Fokus', 'Grund', 'Horisont', 'Ink', 'Jord', 'Klar', 'Linje', 'Modul', 'Nord', 'Origo', 'Pro', 'Qvist', 'Rak', 'Stabil', 'Terra', 'Unit', 'Vind', 'Ytter', 'Zon']
const VARIANTS = ['svart', 'grå', 'vit', 'marinblå', 'röd', 'grön', 'sand', 'antracit']

export const TOTAL_PRODUCTS = 12_486
export const STATUS_PLAN: [ProductStatus, number][] = [
  ['Saknar varukod', 157], ['Behöver granskas', 238], ['Möjlig felklassificering', 96], ['Väntar på komplettering', 41], ['Inaktuell varukod', 12],
]
export const REASONS: Record<string, string> = {
  verified: 'Kod, material och ursprung kontrollerade',
  missing: 'Varukod saknas i registret',
  old: 'Senaste kontroll är äldre än 12 månader',
  mismatch: 'Registrerad kod stämmer inte med produktens material och funktion',
  material: 'Uppgift om material saknas',
  origin: 'Uppgift om ursprungsland saknas',
  retired: 'Varukoden har upphört och måste ersättas',
}
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d

function base(i: number, fam: Family, r: ReturnType<typeof rng>, source: Product['source'], prefix: string): Product {
  const supplierId = r.pick(fam.suppliers)
  const price = r.int(fam.price[0], fam.price[1])
  return {
    id: `${prefix}${String(i + 1).padStart(5, '0')}`,
    sku: `${fam.prefix}-${10000 + i}`,
    name: `${fam.name} ${r.pick(SERIES)} ${r.int(1, 9) * 100}, ${r.pick(VARIANTS)}`,
    category: fam.category, family: fam.id, origin: SUPPLIER_COUNTRY[supplierId], supplierId,
    material: r.pick(fam.materials), usage: fam.usage, code: fam.code, suggested: null, duty: tariff(fam.code)?.duty ?? null,
    lastChecked: addDays(DEMO_TODAY, -r.int(4, 330)), status: 'Verifierad', reason: REASONS.verified,
    weight: round(fam.weight[0] + r.next() * (fam.weight[1] - fam.weight[0]), fam.weight[1] < 1 ? 3 : 1),
    price, image: undefined, erpSynced: true, source,
  }
}

export function applyFault(p: Product, status: ProductStatus, variant: number): Product {
  const fam = FAMILY.get(p.family)!
  switch (status) {
    case 'Saknar varukod': return { ...p, code: null, duty: null, suggested: null, status, reason: REASONS.missing }
    case 'Behöver granskas': return { ...p, lastChecked: addDays(DEMO_TODAY, -(380 + (variant * 37) % 300)), status, reason: REASONS.old }
    case 'Möjlig felklassificering': return { ...p, code: fam.alt[0], duty: tariff(fam.alt[0])?.duty ?? null, suggested: fam.code, status, reason: REASONS.mismatch }
    case 'Väntar på komplettering': return variant < 8 ? { ...p, material: null, status, reason: REASONS.material } : { ...p, origin: null, status, reason: REASONS.origin }
    case 'Inaktuell varukod': return { ...p, code: '94013000', duty: null, suggested: '94013900', status, reason: REASONS.retired }
    default: return p
  }
}
const canMismatch = (p: Product) => { const fam = FAMILY.get(p.family)!; return fam.alt[0] !== fam.code }

export function generateProducts(): Product[] {
  const r = rng(20261222)
  const out: Product[] = []
  // Fasta produkter som demoscenarierna hänvisar till
  const chair = base(0, FAMILY.get('kontorsstol')!, r, 'Register', 'P')
  out.push({ ...chair, sku: 'KS-4120', name: 'Kontorsstol Ergo 300, grå', supplierId: 'S01', origin: 'CN', material: 'Stål, aluminium och textil', weight: 12.4, price: 445, image: 'kontorsstol', lastChecked: '2026-10-14' })
  const led = FAMILY.get('led-arbetslampa')!
  for (let i = 1; i <= 12; i++) out.push({ ...base(i, led, r, 'Register', 'P'), image: i < 4 ? 'led' : undefined })
  for (let i = 13; i < TOTAL_PRODUCTS; i++) out.push(base(i, r.weighted(FAMILIES, (x) => x.share), r, 'Register', 'P'))
  // Fel fördelas deterministiskt efter en blandad ordning
  const order = r.shuffle(Array.from({ length: TOTAL_PRODUCTS - 13 }, (_, i) => i + 13))
  const used = new Set<number>()
  const take = (ok: (p: Product) => boolean) => { const i = order.find((x) => !used.has(x) && ok(out[x]))!; used.add(i); return i }
  for (const [status, count] of [...STATUS_PLAN].reverse())
    for (let k = 0; k < count; k++) {
      const i = take((p) => (status === 'Inaktuell varukod' ? p.family === 'kontorsstol' : status === 'Möjlig felklassificering' ? canMismatch(p) : true))
      out[i] = applyFault(out[i], status, k)
    }
  return out
}

/** 250 produkter som "hämtas" från Dynamics 365. Innehåller brister som regelkontrollen sedan hittar. */
export function generateErpImport(): Product[] {
  const r = rng(365250)
  const pool = FAMILIES.filter((x) => x.share > 0)
  const out = Array.from({ length: 250 }, (_, i) => {
    const p = base(i, r.pick(pool), r, 'Dynamics 365', 'D')
    return { ...p, sku: `D365-${20410 + i}`, lastChecked: addDays(DEMO_TODAY, -r.int(5, 200)) }
  })
  const order = r.shuffle(out.map((_, i) => i))
  const plan: [ProductStatus, number, number][] = [['Saknar varukod', 14, 0], ['Möjlig felklassificering', 9, 0], ['Väntar på komplettering', 6, 0]]
  let c = 0
  for (const [status, count] of plan)
    for (let k = 0; k < count; ) {
      const i = order[c++]
      if (status === 'Möjlig felklassificering' && !canMismatch(out[i])) continue
      out[i] = applyFault(out[i], status, k)
      k++
    }
  return out
}
