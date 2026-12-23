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
  const eng = () => import('@/engine/documents')
  const run = async (id: string) => {
    const e = await eng(), ship = s().shipment(id)!, products = s().linesOf(ship), types = e.requiredDocs(ship).filter((t) => t !== 'spec')
    const facts = e.factsFor([], ship, products), problems = e.factProblems(facts, types)
    const docs = e.docsFromFacts(ship.id, facts, types, [], '2026-12-22T10:00:00', 'Test')
    const expected = ship.lines.map((l, i) => ({ sku: products[i].sku, qty: l.qty }))
    const res = e.reviewDocuments({ docs: e.activeDocs(docs), products, required: types, expectedNet: e.weightOf(ship, products), expected })
    // Underlagen räknas inte som utfärdade dokument: de ger en varning om saknat dokument och inget annat.
    const drafts = types.filter((t) => t in e.DRAFT_ONLY), other = res.findings.filter((f) => !(f.code === 'SAKNAT_DOKUMENT' && (drafts as string[]).includes(f.missing!)))
    return { e, ship, products, types, facts, problems, docs, expected, res, drafts, other }
  }
  it('ger exempelförsändelsen dokument utan avvikelser', async () => {
    const r = await run(DEMO_SHIPMENT)
    expect(r.problems).toEqual([])
    expect(r.other).toEqual([])
    expect(r.res.findings.map((f) => f.missing)).toEqual(r.drafts)
  })
  it('ger varje produkt en egen rad med eget antal i varje försändelse', async () => {
    const e = await eng()
    let multi = 0, blocked = 0, exports = 0, made = 0
    const kinds = new Set<string>()
    for (const ship of s().shipments) {
      const r = await run(ship.id)
      if (r.problems.length) { blocked++; expect(r.products.some((p) => !p.code || !p.origin)).toBe(true); continue }
      made++; if (ship.direction === 'Export') exports++
      if (ship.lines.length > 1) multi++
      r.types.forEach((t) => kinds.add(t))
      for (const d of r.docs.filter((x) => e.LINE_FIELDS[x.type])) {
        expect(d.lines!.map((l) => [l.article, Number(l.quantity.replace(/\D/g, ''))]), `${ship.id} ${d.type}`).toEqual(r.expected.map((x) => [x.sku, x.qty]))
        expect(d.fields.quantity).toBe(e.totalsOf(d.lines!).quantity)
      }
      const inv = r.docs.find((d) => d.type === 'invoice')!
      expect(inv.fields.total).toBe(e.totalsOf(inv.lines!, inv.fields.currency).total)
      expect(r.other.map((f) => `${ship.id} ${f.code}: ${f.what}`)).toEqual([])
      expect(r.res.findings.length).toBe(r.drafts.length)
    }
    expect(multi).toBeGreaterThan(20); expect(exports).toBeGreaterThan(5); expect(made).toBeGreaterThan(100)
    expect([...kinds].sort()).toEqual(['bl', 'cmr', 'coo', 'invoice', 'packing'])
    expect(blocked).toBeGreaterThanOrEqual(0)
  }, 60000)
  it('stoppar skapandet när en uppgift saknas eller är orimlig', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e, f = r.facts
    const bad = (patch: Partial<typeof f.lines[0]>, fields = {}) => e.factProblems({ fields: { ...f.fields, ...fields }, lines: [{ ...f.lines[0], ...patch }] }, r.types).map((x) => x.field)
    expect(bad({ quantity: '' })).toContain('quantity')
    expect(bad({ quantity: '12,5' })).toContain('quantity')
    expect(bad({ quantity: '-3' })).toContain('quantity')
    expect(bad({ origin: '' })).toContain('origin')
    expect(bad({ hsCode: '94' })).toContain('hsCode')
    expect(bad({ article: 'KS-4120, HL-1' })).toContain('article')
    expect(bad({}, { grossWeight: '10 kg' })).toContain('grossWeight')
    expect(bad({}, { packages: '2,5' })).toContain('packages')
    expect(bad({}, { seller: ' ' })).toContain('seller')
    expect(e.factProblems({ ...f, lines: [f.lines[0], f.lines[0]] }, r.types).map((x) => x.field)).toContain('article')
    expect(e.factProblems({ ...f, lines: [] }, r.types).map((x) => x.field)).toContain('lines')
  })
  it('granskningen underkänner sammanslagna rader och fel antal per produkt', async () => {
    const e = await eng(), ship = s().shipments.find((x) => x.lines.length === 2 && x.status !== 'Utkast')!
    const r = await run(ship.id), pack = r.docs.find((d) => d.type === 'packing')!
    const review = (docs: typeof r.docs) => e.reviewDocuments({ docs, products: r.products, required: [], expectedNet: e.weightOf(ship, r.products), expected: r.expected }).findings
    // Det fel som hittades: två produkter på en rad med det sammanlagda antalet
    const merged = { ...pack, lines: [{ ...pack.lines![0], article: pack.fields.article!, description: pack.fields.description!, quantity: pack.fields.quantity!, netWeight: pack.fields.netWeight! }] }
    const a = review(r.docs.map((d) => (d === pack ? merged : d)))
    expect(a.map((f) => f.code)).toEqual(['RADER']); expect(a[0].severity).toBe('Kritiskt fel'); expect(a[0].what).toContain('flera artikelnummer')
    // Utan rader alls
    expect(review(r.docs.map((d) => (d === pack ? { ...pack, lines: undefined } : d)))[0].what).toContain('redovisar inte varorna per produkt')
    // Fel antal på en rad, med rättad totalsumma så att huvudet ser rätt ut
    const swapped = { ...pack, lines: [{ ...pack.lines![0], quantity: `${r.expected[0].qty + 10} pcs` }, { ...pack.lines![1], quantity: `${r.expected[1].qty - 10} pcs` }] }
    const b = review(r.docs.map((d) => (d === pack ? swapped : d)))
    expect(b[0].code).toBe('RADER'); expect(b[0].what).toContain(r.expected[0].sku)
    // Rad som inte hör till försändelsen
    expect(review(r.docs.map((d) => (d === pack ? { ...pack, lines: [...pack.lines!, { ...pack.lines![0], article: 'XX-1' }] } : d)))[0].what).toContain('XX-1')
  })
  it('ett underlag räknas inte som utfärdat dokument och ersätter inte ett uppladdat', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e, draft = r.docs.find((d) => d.type === 'bl')!
    expect(e.isInstruction(draft)).toBe(true)
    expect(e.missingDocs(r.types, e.activeDocs(r.docs))).toEqual(r.drafts)
    expect(r.res.findings.find((f) => f.missing === 'bl')!.what).toContain('bara underlaget')
    // Det utfärdade dokumentet gäller, oavsett vilket som kom först.
    const issued = { ...draft, id: 'bl-utfardat', source: 'Uppladdad' as const, version: 1, state: 'Original' as const }
    const later = e.docsFromFacts(r.ship.id, r.facts, ['bl'], [...r.docs, issued], '2026-12-22T12:00:00', 'Test')
    for (const set of [[...r.docs, issued], [issued, ...r.docs], [...r.docs, issued, ...later]]) expect(e.activeDocs(set).find((d) => d.type === 'bl')!.id).toBe('bl-utfardat')
    expect(e.missingDocs(['bl'], e.activeDocs([...r.docs, issued]))).toEqual([])
    // Dokument som någon annan utfärdar erbjuds aldrig att skapas. De begärs.
    expect(e.creatable(r.ship)).toEqual(['invoice', 'packing'])
    expect(e.creatable()).toEqual(['invoice', 'packing'])
    // Ett underlag som laddas upp igen är fortfarande ett underlag.
    const { isDraftInstruction } = await import('@/lib/extract')
    expect(isDraftInstruction('SHIPPING INSTRUCTION (DRAFT)\nFictitious document')).toBe(true)
    expect(isDraftInstruction('BILL OF LADING\nNo 123')).toBe(false)
    const reup = { ...draft, id: 'bl-igen', source: 'Uppladdad' as const, version: 5, state: 'Original' as const, draftOnly: true }
    expect(e.activeDocs([issued, reup]).find((d) => d.type === 'bl')!.id).toBe('bl-utfardat')
    expect(e.missingDocs(['bl'], e.activeDocs([reup]))).toEqual(['bl'])
    // En ny version behåller dokumentets datum.
    const old = { ...r.docs.find((d) => d.type === 'invoice')!, fields: { ...r.docs.find((d) => d.type === 'invoice')!.fields, date: '2026-11-30' } }
    expect(e.docsFromFacts(r.ship.id, r.facts, ['invoice'], [old], '2026-12-22T12:00:00', 'Test')[0].fields.date).toBe('2026-11-30')
  })
  it('ett pris med tre decimaler läses inte som tusental och håller över en ny version', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    const facts = { fields: r.facts.fields, lines: [{ ...r.facts.lines[0], quantity: '10', unitPrice: '1.2340' }] }
    const v1 = e.docsFromFacts(r.ship.id, facts, ['invoice'], [], '2026-12-22T10:00:00', 'Test')
    expect(parseFloat(v1[0].fields.total!)).toBe(12.34)
    const again = e.factsFor(v1, r.ship, r.products)
    expect(again.lines[0].unitPrice).toBe('1.234')
    const v2 = e.docsFromFacts(r.ship.id, again, ['invoice'], v1, '2026-12-22T11:00:00', 'Test')
    expect(v2[0].fields.total).toBe(v1[0].fields.total)
    expect(v2[0].lines![0].unitPrice).toBe(v1[0].lines![0].unitPrice)
    // Svenskt decimalkomma ger samma värde. Antal med decimaler stoppas.
    expect(e.docsFromFacts(r.ship.id, { ...facts, lines: [{ ...facts.lines[0], unitPrice: '1,234' }] }, ['invoice'], [], '2026-12-22T10:00:00', 'Test')[0].fields.total).toBe(v1[0].fields.total)
    expect(e.factProblems({ ...facts, lines: [{ ...facts.lines[0], quantity: '1.380' }] }, ['invoice']).map((p) => p.text).join()).toContain('heltal')
    expect(e.factProblems({ ...facts, lines: [{ ...facts.lines[0], quantity: '1 380' }] }, ['invoice'])).toEqual([])
    // Ett högt pris med fler än två decimaler behåller sin precision över en ny version.
    const hi = { ...facts, lines: [{ ...facts.lines[0], quantity: '10000', unitPrice: '25.1250' }] }
    const h1 = e.docsFromFacts(r.ship.id, hi, ['invoice'], [], '2026-12-22T10:00:00', 'Test')
    const h2 = e.docsFromFacts(r.ship.id, e.factsFor(h1, r.ship, r.products), ['invoice'], h1, '2026-12-22T11:00:00', 'Test')
    expect(h1[0].lines![0].unitPrice).toContain('25.1250')
    expect(parseFloat(h1[0].fields.total!.replace(/\s/g, ''))).toBe(251250)
    expect(h2[0].fields.total).toBe(h1[0].fields.total)
    expect(e.factProblems({ ...facts, lines: [{ ...facts.lines[0], unitPrice: '0.00001' }] }, ['invoice']).map((p) => p.field)).toContain('unitPrice')
    // En bruttovikt som inte är ett tal stoppas.
    expect(e.factProblems({ ...facts, fields: { ...facts.fields, grossWeight: 'abc' } }, ['invoice', 'packing']).map((p) => p.field)).toContain('grossWeight')
  })
  it('uppgifterna finns kvar när bara ett underlag skapas', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    const facts = { fields: r.facts.fields, lines: [{ ...r.facts.lines[0], description: 'Ändrad beskrivning', quantity: '77' }] }
    const only = e.docsFromFacts('EGEN', facts, ['bl'], [], '2026-12-22T10:00:00', 'Test')
    expect(only[0].lines).toBeUndefined()
    for (const ship of [undefined, r.ship]) {
      const back = e.factsFor(only, ship, ship ? r.products : [])
      expect(back.lines).toHaveLength(1)
      expect(back.lines[0]).toMatchObject({ article: facts.lines[0].article, description: 'Ändrad beskrivning', quantity: '77' })
    }
  })
  it('tal med enhet skrivs om ur det tolkade värdet och en ensam rad visar varukoden i ursprungsunderlaget', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    const facts = { fields: { ...r.facts.fields, grossWeight: '7300,5 kg', packages: '12 pallets' }, lines: r.facts.lines.slice(0, 1) }
    const docs = e.docsFromFacts(r.ship.id, facts, ['invoice', 'coo'], [], '2026-12-22T10:00:00', 'Test')
    expect(docs[0].fields.grossWeight!.replace(/\s/g, '')).toBe('7300.5kg')
    expect(docs[0].fields.packages).toMatch(/^12 pallets$/)
    // En liten vikt blir inte noll, och en för liten vikt stoppas.
    const small = { fields: { ...facts.fields, grossWeight: '0.05' }, lines: [{ ...facts.lines[0], netWeight: '0.04' }] }
    expect(e.factProblems(small, ['invoice', 'packing'])).toEqual([])
    const sd = e.docsFromFacts(r.ship.id, small, ['invoice', 'packing'], [], '2026-12-22T10:00:00', 'Test')
    expect(sd[0].fields.netWeight).toBe('0.04 kg')
    expect(e.factsFor(sd, r.ship, r.products).lines[0].netWeight).toBe('0.04')
    expect(e.factProblems({ ...small, lines: [{ ...small.lines[0], netWeight: '0.004' }] }, ['invoice', 'packing']).map((p) => p.field)).toContain('netWeight')
    // Bruttovikten jämförs med radvikterna som de skrivs i dokumenten.
    const two = { fields: { ...facts.fields, grossWeight: '2.5' }, lines: [{ ...facts.lines[0], netWeight: '1.25' }, { ...facts.lines[0], article: 'XX-2', netWeight: '1.25' }] }
    expect(e.factProblems(two, ['invoice', 'packing']).map((p) => p.field)).toContain('grossWeight')
    expect(e.factProblems({ ...two, fields: { ...two.fields, grossWeight: '2.6' } }, ['invoice', 'packing'])).toEqual([])
    const coo = docs.find((d) => d.type === 'coo')!
    expect(e.shownLines(coo)?.[0].hsCode).toBeTruthy()
    expect(e.shownLines(docs[0])).toBeNull()
  })
  it('artikelnummer som börjar likadant räknas inte som sammanslagna rader', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e, p = r.products[0]
    const products = [{ ...p, sku: 'A-1' }, { ...p, sku: 'A-10' }], line = r.facts.lines[0]
    const facts = { fields: r.facts.fields, lines: [{ ...line, article: 'A-1' }, { ...line, article: 'A-10' }] }
    const docs = e.docsFromFacts('EGEN', facts, ['invoice', 'packing'], [], '2026-12-22T10:00:00', 'Test')
    const expected = facts.lines.map((l) => ({ sku: l.article, qty: Number(l.quantity) }))
    const net = docs[1].lines!.reduce((a, l) => a + parseFloat(l.netWeight.replace(/\s/g, '')), 0)
    const res = e.reviewDocuments({ docs, products, required: [], expectedNet: net, expected })
    expect(res.findings.filter((f) => f.code === 'RADER')).toEqual([])
    // En saknad rad för A-1 döljs inte av raden för A-10.
    const gone = docs.map((d) => ({ ...d, lines: [d.lines![1]] }))
    expect(e.reviewDocuments({ docs: gone, products, required: [], expectedNet: net, expected }).findings.find((f) => f.code === 'RADER')?.what).toContain('saknar rad för A-1,')
    const merged = docs.map((d) => ({ ...d, lines: [{ ...d.lines![0], article: 'A-1 A-10' }] }))
    expect(e.reviewDocuments({ docs: merged, products, required: [], expectedNet: net, expected }).findings.some((f) => f.code === 'RADER')).toBe(true)
  })
  it('begäran bär den gällande fakturans och packlistans uppgifter, även när dokumenten kommer utifrån', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    const up = r.docs.filter((d) => d.type === 'invoice' || d.type === 'packing').map((d) => ({ ...d, source: 'Uppladdad' as const, fields: { ...d.fields, grossWeight: '9 999 kg', seller: 'Annan Säljare Ltd., Ningbo, China' }, lines: d.lines?.map((l, i) => (i === 0 ? { ...l, quantity: '77' } : l)) }))
    expect(e.factsFor(up, r.ship, r.products).fields.grossWeight).not.toBe('9 999 kg')
    const f = e.requestFacts(up, r.ship, r.products), body = e.requestFor('bl', f, r.ship, 'INV-1').body
    expect(f.fields.grossWeight).toBe('9 999 kg')
    expect(f.lines[0].quantity).toBe('77')
    expect(body).toContain('Annan Säljare Ltd., Ningbo, China')
    expect(body).toContain('Gross weight: 9 999 kg')
    // Uppladdade dokument utan rader och utan försändelse: varan står i huvudet och blir en rad.
    const head = (type: 'invoice' | 'packing') => ({ ...up[0], id: type, type, lines: undefined, fields: { docNo: 'X-1', seller: 'Nordtest Oy, Finland', description: 'Wooden toy blocks', quantity: '100 pcs', netWeight: '250 kg', grossWeight: '270 kg', origin: 'Finland' } })
    const lone = e.requestFacts([head('invoice'), head('packing')])
    expect(lone.lines).toHaveLength(1)
    expect(lone.lines[0]).toMatchObject({ description: 'Wooden toy blocks', quantity: '100', netWeight: '250', origin: 'Finland' })
    expect(e.requestFor('bl', lone).body).toContain('Wooden toy blocks')
    // Skapad faktura och uppladdad packlista utan pris, varukod och antal: fakturans uppgifter står kvar.
    const one = { fields: { seller: 'S', buyer: 'B', currency: 'EUR', grossWeight: '270', packages: '4 pallets' }, lines: [{ article: 'A-1', description: 'Blocks', hsCode: '95030039', origin: 'Finland', quantity: '100', unitPrice: '12.5', netWeight: '250' }] }
    const inv = e.docsFromFacts('EGEN', one, ['invoice'], [], '2026-12-22T10:00:00', 'Test')
    const pl = { ...head('packing'), fields: { description: 'Wooden toy blocks', netWeight: '260 kg' } }
    const mixed = e.requestFacts([...inv, pl]).lines
    expect(mixed).toHaveLength(1)
    expect(mixed[0]).toMatchObject({ article: 'A-1', description: 'Wooden toy blocks', quantity: '100', unitPrice: '12.5', netWeight: '260' })
    expect(mixed[0].hsCode.replace(/\s/g, '')).toBe('95030039')
    const plRows = { ...pl, lines: [{ article: 'A-1', description: 'Blocks', hsCode: '', origin: '', quantity: '', unitPrice: '', netWeight: '260 kg', amount: '' }] }
    expect(e.requestFacts([...inv, plRows]).lines[0]).toMatchObject({ quantity: '100', unitPrice: '12.5', netWeight: '260', origin: 'Finland' })
    // Utan dokument utifrån är uppgifterna desamma som i skapandet.
    expect(e.requestFacts(r.docs, r.ship, r.products)).toEqual(e.factsFor(r.docs, r.ship, r.products))
  })
  it('begäran går till leverantören vid import och till utfärdaren vid export, med samma uppgifter som dokumenten', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    expect(r.ship.direction).toBe('Import')
    const bl = e.requestFor('bl', r.facts, r.ship, 'INV-1'), coo = e.requestFor('coo', r.facts, r.ship)
    expect(bl.to).toBe('Leverantören')
    expect(coo.to).toBe('Leverantören')
    expect(bl.subject).toContain(r.ship.id)
    for (const l of r.facts.lines) expect(bl.body).toContain(l.article)
    expect(bl.body).toContain('Commercial invoice: INV-1')
    expect(bl.body).toContain(`Gross weight: ${r.facts.fields.grossWeight}`)
    expect(coo.body).not.toContain('Port of loading')
    const out = { ...r.ship, direction: 'Export' as const }
    const none = e.requestFor('bl', r.facts)
    expect(none.to).toBe('Den som utfärdar dokumentet')
    expect(none.how).toContain('import eller export')
    for (const l of r.facts.lines) expect(none.body).toContain(l.article)
    expect(e.requestFor('bl', r.facts, out).to).toBe('Rederiet eller speditören')
    expect(e.requestFor('cmr', r.facts, out).to).toBe('Transportören')
    expect(e.requestFor('coo', r.facts, out).to).toBe('Handelskammaren')
    expect(e.requestable('bl') && e.requestable('coo') && !e.requestable('invoice')).toBe(true)
  })
  it('en ändrad uppgift ger ny version av alla dokument med samma värde', async () => {
    const r = await run(DEMO_SHIPMENT), e = r.e
    const facts = e.factsFor(r.docs, r.ship, r.products)
    expect(facts.lines).toEqual(r.facts.lines)
    const next = { fields: { ...facts.fields, grossWeight: '7350' }, lines: [{ ...facts.lines[0], quantity: '480' }] }
    const act = e.activeDocs([...r.docs, ...e.docsFromFacts(r.ship.id, next, r.types, r.docs, '2026-12-22T11:00:00', 'Test')])
    expect(act.map((d) => d.version)).toEqual([2, 2, 2])
    expect(act.every((d) => parseFloat(d.fields.grossWeight!.replace(/\s/g, '')) === 7350)).toBe(true)
    expect(act.filter((d) => d.fields.quantity).every((d) => d.fields.quantity === act[0].fields.quantity)).toBe(true)
    expect(e.docTitle(act.find((d) => d.type === 'bl')!).en).toContain('DRAFT')
    expect(e.docTitle(act.find((d) => d.type === 'invoice')!).en).toBe('COMMERCIAL INVOICE')
  })
  it('skapade dokument uppdateras alltid tillsammans', async () => {
    const e = await eng(), line = { article: 'A-1', description: 'Steel bracket, painted', hsCode: '7326 90', origin: 'China', quantity: '10', unitPrice: '2', netWeight: '5' }
    const fields = { seller: 'S', buyer: 'B', incoterm: 'FOB', currency: 'USD', packages: '1', grossWeight: '6', portLoad: 'X', portDischarge: 'Y', container: 'C' }
    await s().createDocs('EGEN', { fields, lines: [line] }, ['invoice', 'packing', 'bl'])
    // Konossementet går inte att skapa: det begärs av den som utfärdar det.
    await s().createDocs('EGEN', { fields, lines: [{ ...line, description: 'Steel bracket, galvanised' }] }, ['invoice'])
    const act = e.activeDocs(s().docsOf('EGEN'))
    expect(act.map((d) => [d.type, d.version, d.fields.description])).toEqual([['invoice', 2, 'Steel bracket, galvanised'], ['packing', 2, 'Steel bracket, galvanised']])
    expect(e.factsFor(s().docsOf('EGEN')).lines[0].description).toBe('Steel bracket, galvanised')
  }, 20000)
})
