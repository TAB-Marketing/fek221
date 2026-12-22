import { beforeEach, describe, expect, it } from 'vitest'
import { SCENARIOS, QUICK } from '@/demo/scenarios'
import { classify, profile } from '@/engine/classify'
import { DEMO_SHIPMENT, unifyPlan, unifyValues } from '@/engine/documents'
import { explain } from '@/engine/explain'
import { PLANS, ROI_DEFAULT, roi } from '@/engine/roi'
import { TIME_MODEL } from '@/data/analytics'
import { ERP_SYNC_STEPS, useStore } from '@/store/store'

const s = () => useStore.getState()
const chair = profile('kontorsstol')!
const ctx = { direction: 'Import' as const, origin: 'CN', from: 'CN', to: 'SE', category: 'Kontorsmöbler', material: 'Stål och textil', usage: 'Kontor' }

describe('förklarbar klassificering', () => {
  const answers = chair.preset, result = classify(chair, answers, ctx)
  const base = { profile: chair, answers, detected: ['frame'], assumed: [], imageKnown: true, ownImage: false, ctx, result }
  it('visar var varje egenskap kommer ifrån', () => {
    const x = explain({ ...base, product: s().product('P00001') })
    expect(x.properties.filter((p) => p.origin === 'bild')).toHaveLength(chair.hotspots.length)
    expect(x.properties.find((p) => p.label === 'Artikelnummer')).toMatchObject({ value: 'KS-4120', origin: 'register' })
    expect(x.properties.filter((p) => p.origin === 'användare')).toHaveLength(4)
    expect(x.properties.find((p) => p.value === 'Metall')?.origin).toBe('register')
  })
  it('går steg för steg från kapitel till TARIC', () => {
    const x = explain(base)
    expect(x.levels.map((l) => l.code)).toEqual(['94', '9401', '940139', '94013900', '9401390000'])
    expect(x.levels[1].why.join(' ')).toContain('rubrik 9401')
    expect(x.levels[2].why).toHaveLength(2)
  })
  it('förklarar varför alternativen valts bort', () => {
    const x = explain(base)
    expect(x.rejected.map((r) => r.code)).toEqual(['94013100', '94017100'])
    expect(x.rejected[0].why).toContain('om stommen är av trä')
  })
  it('redovisar det som saknas i stället för att fylla i', () => {
    const own = explain({ ...base, imageKnown: false, ownImage: true, assumed: ['padded'] })
    expect(own.properties.some((p) => p.origin === 'bild')).toBe(false)
    expect(own.missing.join(' ')).toContain('Bilden är inte tolkad')
    expect(own.missing.join(' ')).toContain('Analysen antog svaret')
    expect(own.missing.at(-1)).toContain('bindande klassificeringsbesked')
  })
  it('hittar inte på källor', () => {
    const x = explain(base)
    expect(x.sources).toEqual(result.sources)
    expect(x.sources.every((q) => /tullverket\.se|europa\.eu/.test(q.url ?? ''))).toBe(true)
  })
})

describe('ekonomiska antaganden', () => {
  it('följer grundfallet exakt', () => {
    expect(ROI_DEFAULT).toEqual({ shipments: 200, minutes: 15, minutesAfter: 5, hourly: 400, errorRate: 0, errorCost: 0, errorReduction: 0, fee: 2995, setup: 0 })
    const r = roi(ROI_DEFAULT)
    expect(Math.round(r.net)).toBe(10_338)
    expect(Math.round(r.year)).toBe(124_060)
    expect(r.errors).toBe(0)
  })
  it('har samma priser och tider i hela appen', () => {
    expect(PLANS.map((p) => [p.name, p.fee])).toEqual([['Starter', 995], ['Business', 2995], ['Enterprise', 9995]])
    expect(PLANS.find((p) => p.id === s().settings.plan)?.fee).toBe(ROI_DEFAULT.fee)
    expect(s().roi).toEqual(ROI_DEFAULT)
    expect(TIME_MODEL).toEqual({ before: 15, after: 5 })
    expect(QUICK.steps.at(-1)!.say).toContain('10 338 kr')
  })
})

describe('snabbpresentationen', () => {
  beforeEach(() => { useStore.setState({ demo: { open: false, scenario: null, step: 0, startedAt: 0, busy: false }, toasts: [] }) })
  it('har tolv steg och behåller de fem scenarierna', () => {
    expect(QUICK.steps).toHaveLength(12)
    expect(SCENARIOS.map((x) => x.id)).toEqual([1, 2, 3, 4, 5])
  })
  it('går från saknad varukod till noll avvikelser utan dubbla registreringar', async () => {
    const before = s().counts
    s().prepareScenario(0)
    expect(s().product('P00001')).toMatchObject({ code: null, status: 'Saknar varukod' })
    expect(s().counts.missing).toBe(before.missing + 1)
    for (const step of QUICK.steps.slice(0, 6)) await step.run?.()
    expect(s().product('P00001')).toMatchObject({ code: '9401390000', status: 'Verifierad', erpSynced: false })
    expect(s().classify.erp).toMatchObject({ phase: 'review', before: { code: null, sku: 'KS-4120' } })

    const synced = () => s().audit.filter((a) => a.action.startsWith('Varukoder synkroniserade')).length
    const history = () => s().integrations.find((i) => i.id === 'd365')!.history.length
    const a0 = synced(), h0 = history()
    await QUICK.steps[6].run?.()
    expect(s().classify.erp).toMatchObject({ phase: 'done', step: ERP_SYNC_STEPS.length - 1 })
    expect(s().product('P00001')!.erpSynced).toBe(true)
    await s().syncClassification()
    expect(s().syncProducts(['P00001'])).toBe(false)
    expect([synced() - a0, history() - h0]).toEqual([1, 1])
    expect(s().counts).toEqual(before)

    await QUICK.steps[7].run?.()
    expect(s().shipment(DEMO_SHIPMENT)!.findings).toHaveLength(5)
    expect(s().baselines[DEMO_SHIPMENT]).toHaveLength(5)
    await QUICK.steps[9].run?.()
    const ship = s().shipment(DEMO_SHIPMENT)!, base = s().baselines[DEMO_SHIPMENT]
    expect(ship.findings).toHaveLength(0)
    expect(ship.status).toBe('Klar för intern granskning')
    expect(base).toHaveLength(5)
    const weight = base.find((b) => b.id === 'NETTOVIKT')!
    const plain = (v?: string) => v?.replace(/\s/g, ' ')
    expect(plain(weight.before.find((x) => x.deviates)?.value)).toBe('6 450 kg')
    expect(weight.after?.map((x) => plain(x.value))).toEqual(['6 200 kg', '6 200 kg'])
    expect(s().audit.some((a) => /myndighet.*godkän/i.test(`${a.action} ${a.after ?? ''}`))).toBe(false)
  }, 30_000)
  it('lägger tillbaka stolen om presentationen avbryts', () => {
    const before = s().counts
    s().prepareScenario(0)
    s().leaveScenario(0)
    expect(s().counts).toEqual(before)
  })
  it('visar inga aviseringar under en presentation, utom stopp', () => {
    useStore.setState({ demo: { open: false, scenario: 0, step: 1, startedAt: 1, busy: false } })
    s().toast('Klart'); s().toast('Stopp', 'fel')
    expect(s().toasts.map((t) => t.kind)).toEqual(['fel'])
  })
})

describe('genomgående rättning', () => {
  const setup = async () => { s().setReview({ shipmentId: DEMO_SHIPMENT }); s().loadDemoDocs(); await s().runReview(true); return s().findingsOf(DEMO_SHIPMENT).find((f) => f.id === 'NETTOVIKT')! }
  const kg = (v: string) => v.replace(/\s/g, '')
  it('visar de värden som skiljer sig och var de står', async () => {
    const plan = unifyPlan(await setup())!
    expect(plan.field).toBe('netWeight')
    expect(plan.options.map((o) => kg(o.value)).sort()).toEqual(['6200kg', '6450kg'])
    expect(plan.options.find((o) => kg(o.value) === '6450kg')!.docs).toEqual(['packing'])
    expect(plan.options.find((o) => kg(o.value) === '6200kg')!.registry).toBe(true)
    expect(kg(plan.suggested)).toBe('6200kg')
  })
  it('ändrar bara de dokument som avviker från det valda värdet', async () => {
    const plan = unifyPlan(await setup())!, ok = plan.options.find((o) => kg(o.value) === '6200kg')!.value, bad = plan.options.find((o) => kg(o.value) === '6450kg')!.value
    expect(unifyValues(plan, ok).map((v) => v.type)).toEqual(['packing'])
    expect(unifyValues(plan, bad).map((v) => v.type).sort()).toEqual(plan.refs.filter((r) => r.value !== bad).map((r) => r.type).sort())
    expect(unifyValues(plan, '6 300 kg')).toHaveLength(plan.refs.length)
  })
  it('inför värdet som nya versioner, lämnar originalen orörda och granskar om', async () => {
    const f = await setup(), plan = unifyPlan(f)!, before = s().docsOf(DEMO_SHIPMENT), orig = before.find((d) => d.type === 'packing')!
    await s().unifyField(DEMO_SHIPMENT, f, unifyValues(plan, plan.suggested))
    const after = s().docsOf(DEMO_SHIPMENT), made = after.filter((d) => !before.includes(d))
    expect(made.map((d) => d.type)).toEqual(['packing'])
    expect(made[0].state).toBe('Godkänt utkast')
    expect(kg(made[0].fields.netWeight!)).toBe('6200kg')
    expect(after.find((d) => d.id === orig.id)!.fields.netWeight).toBe(orig.fields.netWeight)
    expect(s().findingsOf(DEMO_SHIPMENT).filter((x) => x.state !== 'Åtgärdad').some((x) => x.id === 'NETTOVIKT')).toBe(false)
  })
  it('avstår när avvikelsen gäller olika slags uppgifter', async () => {
    await setup()
    for (const f of s().findingsOf(DEMO_SHIPMENT)) { const p = unifyPlan(f); if (p) expect(new Set(p.refs.map((r) => r.field)).size).toBe(1) }
  })
})

describe('granskningens anmärkningar', () => {
  it('räknar in merkostnaden när kontrollen tar längre tid med ClearPort', () => {
    const r = roi({ ...ROI_DEFAULT, minutes: 15, minutesAfter: 20 })
    expect(r.saved).toBe(-5)
    expect(Math.round(r.net)).toBe(Math.round(-(200 * 5 / 60) * 400 - 2995))
  })
  it('behåller markeringen av antagna svar när analysen körs om med en ny uppgift', async () => {
    const q = chair.questions.map((x) => x.id), [first, second] = q
    s().resetClassify('text'); s().chooseProfile(chair.id, { method: 'text', name: 'Stol', sourceText: '', ctx })
    useStore.setState({ classify: { ...s().classify, answers: {} } })
    await s().runClassify(chair.preset)
    expect(s().classify.assumed).toEqual(expect.arrayContaining([first, second]))
    await s().runClassify({ [first]: chair.preset[first] })
    expect(s().classify.assumed).not.toContain(first)
    expect(s().classify.assumed).toContain(second)
  }, 20000)
})

describe('eftervärden i granskningsresultatet', () => {
  it('visar den senaste versionens värde när ett rättat dokument ersätts igen', async () => {
    const { trackBaseline } = await import('@/store/store')
    const doc = (version: number, value: string) => ({ type: 'invoice', version, fields: { description: value } }) as never
    const first = [{ id: 'a', title: 'T', severity: 'Kritisk', label: 'Varubeskrivning', before: [{ source: 'Handelsfaktura', value: 'Stol', deviates: true, type: 'invoice', field: 'description' }] }] as never
    const v2 = trackBaseline(first, [], [doc(2, 'Kontorsstol av stål')])
    expect(v2[0].after?.[0].value).toBe('Kontorsstol av stål')
    const v3 = trackBaseline(v2, [], [doc(3, 'Kontorsstol av stål, stoppad')])
    expect(v3[0].after?.[0]).toMatchObject({ value: 'Kontorsstol av stål, stoppad' })
    expect(v3[0].after?.[0].source).toContain('v3')
    expect(v3[0].before[0].value).toBe('Stol')
  })
})

describe('skapa dokument ur samma uppgifter', () => {
  it('ger dokument utan avvikelser för exempelförsändelsen', async () => {
    const { creatable, docsFromFacts, factsFor, missingFacts, reviewDocuments, requiredDocs, weightOf, activeDocs } = await import('@/engine/documents')
    const ship = s().shipment(DEMO_SHIPMENT)!, products = s().linesOf(ship), types = creatable(ship)
    const facts = factsFor([], ship, products)
    expect(missingFacts(facts, types)).toEqual([])
    const docs = docsFromFacts(ship.id, facts, types, [], '2026-12-22T10:00:00', 'Test')
    for (const k of ['description', 'grossWeight', 'packages'] as const) expect(new Set(docs.filter((d) => k in d.fields).map((d) => d.fields[k])).size).toBe(1)
    const res = reviewDocuments({ docs: activeDocs(docs), products, required: requiredDocs(ship).filter((t) => t !== 'spec'), expectedNet: weightOf(ship, products) })
    expect(res.findings).toEqual([])
  })
  it('en ändrad uppgift ger ny version av alla dokument med samma värde', async () => {
    const { docsFromFacts, factsFor, activeDocs, docTitle } = await import('@/engine/documents')
    const ship = s().shipment(DEMO_SHIPMENT)!, products = s().linesOf(ship)
    const v1 = docsFromFacts(ship.id, factsFor([], ship, products), ['invoice', 'packing', 'bl'], [], '2026-12-22T10:00:00', 'Test')
    const facts = { ...factsFor(v1, ship, products), grossWeight: '7 350 kg' }
    const all = [...v1, ...docsFromFacts(ship.id, facts, ['invoice', 'packing', 'bl'], v1, '2026-12-22T11:00:00', 'Test')]
    const act = activeDocs(all)
    expect(act.map((d) => d.version)).toEqual([2, 2, 2])
    expect(act.every((d) => d.fields.grossWeight === '7 350 kg')).toBe(true)
    expect(docTitle(act.find((d) => d.type === 'bl')!).en).toContain('DRAFT')
    expect(docTitle(act.find((d) => d.type === 'invoice')!).en).toBe('COMMERCIAL INVOICE')
  })
})

describe('skapade dokument hålls ihop', () => {
  it('förifyller med den senast skapade versionens värde', async () => {
    const { docsFromFacts, factsFor } = await import('@/engine/documents')
    const v1 = docsFromFacts('X', { description: 'A' }, ['invoice', 'packing', 'bl'], [], '2026-12-22T10:00:00', 'Test')
    const v2 = docsFromFacts('X', { description: 'B' }, ['invoice'], v1, '2026-12-22T11:00:00', 'Test')
    expect(factsFor([...v1, ...v2]).description).toBe('B')
  })
  it('uppdaterar alla redan skapade dokument även när färre väljs', async () => {
    const { activeDocs } = await import('@/engine/documents')
    await s().createDocs('EGEN', { description: 'A' }, ['invoice', 'packing', 'bl'])
    await s().createDocs('EGEN', { description: 'B' }, ['invoice'])
    const act = activeDocs(s().docsOf('EGEN'))
    expect(act.map((d) => [d.type, d.version, d.fields.description])).toEqual([['invoice', 2, 'B'], ['packing', 2, 'B'], ['bl', 2, 'B']])
  }, 20000)
})
