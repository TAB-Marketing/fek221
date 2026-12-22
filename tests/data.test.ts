import { describe, expect, it } from 'vitest'
import { generateErpImport, generateProducts, STATUS_PLAN, TOTAL_PRODUCTS } from '@/data/products'
import { ACTIVE_COUNT, generateShipments, isActive } from '@/data/shipments'
import { checkProduct } from '@/engine/productCheck'
import { DEMO_SHIPMENT, buildDocs, correctedVersion, openFindings, requiredDocs, reviewDocuments, weightOf } from '@/engine/documents'

const products = generateProducts()
const shipments = generateShipments(products)
const count = (s: string) => products.filter((p) => p.status === s).length

describe('testdata', () => {
  it('ger exakt de nyckeltal som dashboarden utlovar', () => {
    expect(products).toHaveLength(TOTAL_PRODUCTS)
    expect(count('Verifierad')).toBe(11_942)
    for (const [s, n] of STATUS_PLAN) expect(count(s)).toBe(n)
    expect(shipments.filter(isActive)).toHaveLength(ACTIVE_COUNT)
    expect(shipments.reduce((a, s) => a + openFindings(s).length, 0)).toBe(23)
    expect(shipments.filter((s) => openFindings(s).some((f) => f.severity === 'Kritiskt fel'))).toHaveLength(3)
    expect(products.filter((p) => !p.material)).toHaveLength(8)
  })
  it('är reproducerbar', () => expect(generateProducts()).toEqual(products))
  it('har unika id och artikelnummer', () => {
    expect(new Set(products.map((p) => p.id)).size).toBe(products.length)
    expect(new Set(products.map((p) => p.sku)).size).toBe(products.length)
  })
  it('regelkontrollen kommer fram till samma status som registret', () => {
    const diff = products.filter((p) => checkProduct(p).status !== p.status)
    expect(diff.slice(0, 3)).toEqual([])
  })
  it('hittar 29 avvikelser i importen från Dynamics', () => {
    const imp = generateErpImport()
    expect(imp).toHaveLength(250)
    expect(imp.filter((p) => checkProduct({ ...p, status: 'Behöver granskas', suggested: null }, false).status !== 'Verifierad')).toHaveLength(29)
  })
})

describe('dokumentgranskning', () => {
  const s = shipments.find((x) => x.id === DEMO_SHIPMENT)!
  const ps = [products[0]]
  const run = (docs: ReturnType<typeof buildDocs>) => reviewDocuments({ docs, products: ps, required: requiredDocs(s), expectedNet: weightOf(s, ps) })
  const docs = buildDocs(s, ps)
  it('hittar exakt fem avvikelser i originaldokumenten', () => {
    expect(run(docs).findings.map((f) => f.code)).toEqual(['NETTOVIKT', 'KOLLIN', 'URSPRUNG', 'KLASSIFICERING', 'BESKRIVNING'])
    expect(run(docs).findings[0].fix).toEqual([{ type: 'packing', field: 'netWeight', value: expect.stringMatching(/^6.200 kg$/) }])
  })
  it('hittar inga avvikelser i den korrigerade versionen', () => {
    const fixed = correctedVersion(docs, run(docs).findings, 'x', 'y')
    expect(fixed.map((d) => d.type).sort()).toEqual(['invoice', 'packing'])
    const all = docs.map((d) => fixed.find((f) => f.type === d.type) ?? d)
    const res = run(all)
    expect(res.findings).toEqual([])
    expect(res.checks.every((c) => c.status === 'Godkänd')).toBe(true)
  })
  it('ger inga falska fel för rena försändelser', () => {
    for (const x of shipments.filter((q) => !q.inject.length)) {
      const xp = x.lines.map((l) => products.find((p) => p.id === l.productId)!)
      const res = reviewDocuments({ docs: buildDocs(x, xp), products: xp, required: requiredDocs(x), expectedNet: weightOf(x, xp) })
      expect(res.findings.map((f) => `${x.id} ${f.code} ${f.what}`)).toEqual([])
    }
  })
})
