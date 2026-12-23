import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_SHIPMENT } from '@/engine/documents'
import { activeBooking, bookingBlockers, bookingDrift, formErrors, formFor, goodsFrom, termOf, weBook } from '@/engine/freight'
import { freight } from '@/services/freight'
import { useStore } from '@/store/store'

const s = () => useStore.getState()
const ship = () => s().shipment(DEMO_SHIPMENT)!
const blockers = () => bookingBlockers(ship(), s().docsOf(DEMO_SHIPMENT), s().linesOf(ship()))
const form = (patch = {}) => ({ ...formFor(ship(), 'FOB', 'dhl-gf'), volume: '62,5', dangerous: 'nej' as const, ...patch })
const ready = async () => { s().loadDemoDocs(); await s().runReview(true); s().loadCorrected(); await s().runReview(true) }

describe('fraktbokning', () => {
  beforeEach(() => { s().setUser('U1'); s().prepareScenario(2) })

  it('stoppas tills dokumenten är granskade och rättade', async () => {
    expect(blockers().map((b) => b.title)).toContain('Handelsfaktura och packlista saknas')
    s().loadDemoDocs()
    expect(blockers().map((b) => b.title)).toContain('Dokumenten är inte granskade')
    await s().runReview(true)
    expect(blockers().at(-1)!.title).toMatch(/fel i dokumenten stoppar bokningen/)
    expect(await s().bookFreight(DEMO_SHIPMENT, form())).toBe(false)
    s().loadCorrected(); await s().runReview(true)
    expect(blockers()).toEqual([])
  })
  it('använder dokumentens uppgifter och bokar bara en gång', async () => {
    await ready()
    const both = await Promise.all([s().bookFreight(DEMO_SHIPMENT, form()), s().bookFreight(DEMO_SHIPMENT, form())])
    expect(both).toEqual([true, false])
    expect(s().bookings[DEMO_SHIPMENT]).toHaveLength(1)
    const b = activeBooking(s().bookings[DEMO_SHIPMENT])!
    expect(b).toMatchObject({ ref: 'SIM-0847-1', simulated: true, carrier: 'DHL Global Forwarding' })
    expect(b.request).toMatchObject({ volumeM3: 62.5, incoterm: 'FOB', goods: { packages: 25, grossKg: 7300, invoiceNo: 'INV-0847-26' } })
    expect(await s().bookFreight(DEMO_SHIPMENT, form())).toBe(false)
    expect(s().audit[0].action).toBe('Frakt bokad (simulerat)')
  })
  it('visar när dokumenten har ändrats och går att boka om', async () => {
    await ready(); await s().bookFreight(DEMO_SHIPMENT, form())
    const b = activeBooking(s().bookings[DEMO_SHIPMENT])!, docs = s().docsOf(DEMO_SHIPMENT)
    expect(bookingDrift(b, ship(), docs)).toEqual([])
    const changed = docs.map((d) => (d.type === 'packing' ? { ...d, fields: { ...d.fields, packages: '26 pallets' } } : d))
    expect(bookingDrift(b, ship(), changed)).toEqual([{ label: 'Antal kollin', booked: '25 pallar', now: '26 pallar' }])
    const cartons = docs.map((d) => (d.type === 'packing' ? { ...d, fields: { ...d.fields, packages: '25 cartons' } } : d))
    expect(bookingDrift(b, ship(), cartons)).toEqual([{ label: 'Antal kollin', booked: '25 pallar', now: '25 kartonger' }])
    await s().cancelFreight(DEMO_SHIPMENT)
    expect(await s().bookFreight(DEMO_SHIPMENT, form({ carrierId: 'maersk' }))).toBe(true)
    expect(s().bookings[DEMO_SHIPMENT].map((x) => [x.ref, x.status])).toEqual([['SIM-0847-1', 'Avbokad'], ['SIM-0847-2', 'Bokad']])
  })
  it('försvinner när demon nollställs mitt i en bokning', async () => {
    await ready()
    const p = s().bookFreight(DEMO_SHIPMENT, form())
    s().prepareScenario(2)
    expect(await p).toBe(false)
    expect(s().bookings[DEMO_SHIPMENT]).toBeUndefined()
  })
  it('stoppas av andra parter, saknad varukod och saknad varubeskrivning', async () => {
    await ready()
    const docs = s().docsOf(DEMO_SHIPMENT)
    const titles = (fields: object) => bookingBlockers(ship(), docs.map((d) => ({ ...d, fields: { ...d.fields, ...fields } })), s().linesOf(ship())).map((b) => b.title)
    expect(titles({ buyer: 'Annat Bolag AB, Malmö, Sweden' })).toContain('Parterna stämmer inte med försändelsen')
    expect(titles({ seller: '' })).toContain('Parterna stämmer inte med försändelsen')
    expect(titles({ hsCode: '' })).toContain('Varukoden saknas')
    expect(titles({ description: '' })).toContain('Varubeskrivningen saknas')
    expect(titles({ buyer: 'NORDIC TRADE AB, Göteborg' })).toEqual([])
    await s().bookFreight(DEMO_SHIPMENT, form())
    const b = activeBooking(s().bookings[DEMO_SHIPMENT])!
    expect(bookingDrift(b, ship(), docs.map((d) => ({ ...d, fields: { ...d.fields, buyer: 'Annat Bolag AB' } }))).map((d) => d.label)).toEqual(['Köpare'])
  })
  it('följer leveransvillkoret', () => {
    const x = ship()
    expect(weBook(x, 'FOB')).toBe(true)
    expect(weBook(x, 'DAP')).toBe(false)
    expect(weBook({ ...x, direction: 'Export' }, 'DAP')).toBe(true)
    expect(weBook({ ...x, direction: 'Export' }, 'FOB')).toBe(false)
    const dap = s().shipments.find((y) => y.direction === 'Import' && y.incoterm === 'DAP' && y.status === 'Godkänd internt')!
    expect(termOf(dap, s().docsOf(dap.id))).toBe('DAP')
    expect(bookingBlockers(dap, s().docsOf(dap.id), s().linesOf(dap))[0].title).toBe('Säljaren bokar frakten')
  })
  it('går att boka för exempelförsändelser utan fel, även vägtransport', () => {
    const ok = s().shipments.filter((x) => x.status === 'Godkänd internt' && !bookingBlockers(x, s().docsOf(x.id), s().linesOf(x)).length)
    expect(new Set(ok.map((x) => x.mode))).toContain('Vägtransport')
    for (const x of ok) { const g = goodsFrom(s().docsOf(x.id)); expect(g.packages).toBe(x.packages); expect(g.grossKg).toBeGreaterThan(0); expect(freight.carriers(x.mode).length).toBeGreaterThan(0) }
  })
  it('kräver volym, svar om farligt gods och rimligt datum', () => {
    const ids = ['dhl-gf']
    expect(Object.keys(formErrors(formFor(ship(), 'FOB', ''), ship(), ids)).sort()).toEqual(['carrierId', 'dangerous', 'volume'])
    expect(formErrors(form({ dangerous: 'ja' }), ship(), ids).dangerous).toContain('särskild deklaration')
    expect(formErrors(form({ date: '2027-02-01' }), ship(), ids).date).toContain('efter')
    expect(formErrors(form({ volume: '-3' }), ship(), ids).volume).toBeTruthy()
    expect(formErrors(form(), ship(), ids)).toEqual({})
  })
})
