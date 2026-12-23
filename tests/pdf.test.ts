import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DocRecord, Product } from '@/data/types'
import { activeDocs, buildDocs, LINE_FIELDS, openIssues, patchDoc, refreshTotals, reviewDocuments, rowColumns } from '@/engine/documents'
import { interpret, readPdf, type Extracted } from '@/lib/extract'
import { parseNumber } from '@/lib/format'
import { documentPdf } from '@/lib/pdf'
import { columnKind, plain, readNumber, readRows } from '@/lib/tableRows'
import { useStore } from '@/store/store'

const read = async (name: string) => { const b = readFileSync(`tests/pdf/${name}.pdf`); return interpret(await readPdf(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), `${name}.pdf`) }
const asDoc = (x: Extracted): DocRecord => ({ id: x.type, shipmentId: 'test', version: 1, state: 'Original', source: 'Uppladdad', createdAt: '', createdBy: '', type: x.type, fields: x.fields, lines: x.lines, reading: x.reading })
const rowsOf = (x: Extracted) => x.lines!.map((l) => [l.article, parseNumber(l.quantity)])
const rader = (docs: DocRecord[], expected?: { sku: string; qty: number }[], products: Product[] = []) => reviewDocuments({ docs, products, required: [], expected }).findings.find((f) => f.code === 'RADER')

describe('varurader ur uppladdade PDF:er', () => {
  it('läser centrerade celler med brutna rubriker, brutna artikelnummer och frakt', async () => {
    const x = await read('faktura-kina')
    expect(x.lines!.map((l) => [l.article, l.hsCode, l.origin, l.quantity, l.unitPrice, l.amount])).toEqual([
      ['KS-4120', '9401 39 00', 'China', '300 PCS', '46.80', '14,040.00'], ['SB-2210', '9403 10 58', 'China', '120 PCS', '142.50', '17,100.00'], ['LP-0815', '9405 11 40', 'Vietnam', '1,250 PCS', '8.96', '11,200.00']])
    expect(x.lines![0].description).toBe('Office chair Ergo 300, swivel, height adjustable, steel and aluminium base, textile upholstery')
    expect(x.reading).toEqual({ issues: [], extra: 850 })
    expect(x.fields).toMatchObject({ quantity: '1,670 pcs', total: '43,190.00 USD', currency: 'USD' })
    expect(rader([asDoc(x)])).toBeUndefined()
  })
  it('blandar inte ihop antal, kollin och antal per kartong, och stämmer av mot fakturan', async () => {
    const x = await read('packlista-liggande'), inv = await read('faktura-kina')
    expect(x.type).toBe('packing'); expect(rowsOf(x)).toEqual([['KS-4120', 300], ['SB-2210', 120], ['LP-0815', 1250]])
    expect(x.lines!.map((l) => parseNumber(l.netWeight))).toEqual([3720, 4560, 3000])
    expect(x.fields).toMatchObject({ packages: '395', netWeight: '11,280.0 kg', grossWeight: '12,380.0 kg' })
    expect(rader([asDoc(inv), asDoc(x)])).toBeUndefined()
    const other = asDoc({ ...x, lines: x.lines!.map((l, i) => (i === 1 ? { ...l, quantity: '110 PCS' } : i === 0 ? { ...l, quantity: '310 PCS' } : l)) })
    expect(rader([asDoc(inv), other])?.what).toContain('KS-4120: handelsfaktura 300 st, packlista 310 st.')
  })
  it('läser svenska tal, enhet i egen kolumn och moms under tabellen', async () => {
    const x = await read('faktura-svensk')
    expect(x.lines!.map((l) => [l.article, parseNumber(l.quantity), parseNumber(l.unitPrice), parseNumber(l.amount)])).toEqual([['TR-1001', 1200, 84.5, 101400], ['HA-2002', 450, 32.25, 14512.5], ['HA-2003', 80, 61, 4880]])
    expect(x.reading).toEqual({ issues: [], extra: 30198.13, derived: ['quantity'] }); expect(rader([asDoc(x)])).toBeUndefined()
  })
  it('läser 90 rader över tre sidor utan att ta med överförda summor', async () => {
    const x = await read('faktura-tre-sidor')
    expect(rowsOf(x)).toEqual(Array.from({ length: 90 }, (_, i) => [`WZ-${5001 + i}`, 10 * (i + 1)]))
    expect(x.reading!.issues).toEqual([]); expect(rader([asDoc(x)])).toBeUndefined()
  })
  it('läser varukod, ursprung och vikt som står under raden, även när sida två saknar rubriker', async () => {
    const x = await read('faktura-detaljrader')
    expect(x.lines!.map((l) => [l.article, l.hsCode, l.origin, l.netWeight, parseNumber(l.unitPrice)])).toEqual([['BM-7001', '8467 21 10', 'Germany', '72 kg', 89.5], ['BM-7002', '8467 21 10', 'Germany', '61.5 kg', 129], ['TG-3100', '8203 20 00', 'Taiwan', '150 kg', 4.125], ['NY-3200', '8204 11 00', 'Taiwan', '198 kg', 3.2]])
  })
  it('läser en roterad sida', async () => { expect(rowsOf(await read('packlista-roterad'))).toEqual([['T-900', 2400], ['T-901', 800]]) })
  it('varnar när filen innehåller ett dokument till', async () => {
    const x = await read('faktura-och-packlista')
    expect(x.type).toBe('invoice'); expect(rowsOf(x)).toEqual([['A-1', 100], ['A-2', 100]])
    expect(rader([asDoc(x)])?.what).toContain('annat dokument från sida 2')
  })
  it('varnar för varje uppgift som inte går att läsa säkert och gissar inte', async () => {
    const x = await read('packlista-osaker'), f = rader([asDoc(x)])!
    expect(x.lines!.map((l) => l.quantity)).toEqual(['100 pcs', '', '', '5 pcs'])
    for (const t of ['vikten 1.250 kg kan läsas både', 'antalet kunde inte läsas (TBA)', 'antalet anges i doz', 'vikten anges inte i kilo (44 lbs)', 'saknar artikelnummer', 'ingen summa att stämma av']) expect(f.what).toContain(t)
    expect(f.severity).toBe('Varning')
  })
  it('varnar när raderna inte ger dokumentets summa och räknar ihop en artikel på flera rader', async () => {
    const x = await read('packlista-fel-summa'), f = rader([asDoc(x)], [{ sku: 'A-1', qty: 100 }, { sku: 'A-2', qty: 100 }])!
    expect(f.what).toContain('raderna summerar till 200 st, men dokumentet anger 250'); expect(f.what).not.toContain('A-1. Försändelsen')
    expect(rader([asDoc(x)], [{ sku: 'A-1', qty: 90 }, { sku: 'A-2', qty: 100 }])?.severity).toBe('Kritiskt fel')
  })
  it('en faktura för en enda vara utan tabell läses som tidigare', async () => {
    const x = await read('faktura-en-produkt')
    expect(x.lines).toBeUndefined(); expect(x.reading).toBeUndefined(); expect(x.fields).toMatchObject({ article: 'KS-4120', quantity: '500 pcs' })
  })
  it('dokument som ClearPort har skrivit ut läses tillbaka med samma rader', { timeout: 60_000 }, async () => {
    const st = useStore.getState(), ships = st.shipments.filter((s) => s.lines.length > 1).slice(0, 6)
    expect(ships.length).toBeGreaterThan(2)
    for (const s of ships) for (const d of activeDocs(buildDocs(s, st.linesOf(s), true)).filter((x) => LINE_FIELDS[x.type])) {
      const x = interpret(await readPdf(await (await documentPdf(d)).arrayBuffer()), 'fil.pdf')
      expect(x.type).toBe(d.type)
      expect(x.lines?.map((l) => [l.article, parseNumber(l.quantity), parseNumber(l.netWeight), parseNumber(l.amount)]), `${s.id} ${d.type}`).toEqual(d.lines!.map((l) => [l.article, parseNumber(l.quantity), LINE_FIELDS[d.type]!.includes('netWeight') ? parseNumber(l.netWeight) : null, LINE_FIELDS[d.type]!.includes('amount') ? parseNumber(l.amount) : null]))
      expect(rader([{ ...asDoc(x) }], s.lines.map((l, i) => ({ sku: st.linesOf(s)[i].sku, qty: l.qty })), st.linesOf(s)), `${s.id} ${d.type}`).toBeUndefined()
    }
  })
  it('text utan läsbara rader ger en varning och inget godkännande', () => {
    const x = interpret({ text: 'COMMERCIAL INVOICE\nInvoice No: 12345', lines: [] }, 'a.txt')
    expect(rader([asDoc(x)])?.what).toContain('Inga varurader kunde läsas')
  })
  it('rader som en människa har rättat varnar inte längre', () => {
    const st = useStore.getState(), d = { ...asDoc({ type: 'packing', fields: { quantity: '5 pcs' }, boxes: {}, text: '', draft: false, reading: { issues: ['Rad 1: oklart.'] } }), id: 'x1' }
    st.addDocs('egna-test', [d])
    st.updateDocFields('egna-test', 'x1', { quantity: '5 pcs' }, 'packing', [{ article: 'A-1', description: 'Mug', hsCode: '', origin: '', quantity: '5 pcs', unitPrice: '', netWeight: '3 kg', amount: '' }])
    const y = useStore.getState().docsOf('egna-test')[0]
    expect(y.reading).toEqual({ issues: [], confirmed: true }); expect(rader([y])).toBeUndefined()
  })
  it('varnar för andra enheter än styck och kilo, även när enheten bara står i rubriken', () => {
    const table = (qty: string, net: string, q: string, w: string) => {
      const X = [0.05, 0.25, 0.55, 0.75], cells = [['Item No', 'Description', qty, net], ['A-1', 'Mug', q, w], ['Total', '', q, w]]
      return readRows(cells.flatMap((r, i) => r.flatMap((str, j) => (str ? [{ str, x: X[j], y: 0.2 + i * 0.03, w: str.length * 0.008, h: 0.012, em: 0.016, page: 1 }] : []))))
    }
    for (const u of ['Quantity (doz)', 'Qty dozen', 'Quantity (m)']) { const t = table(u, 'Net weight', '10', '5 kg'); expect(t.lines[0].quantity, u).toBe(''); expect(t.issues.join(), u).toContain('inte i styck') }
    for (const w of ['500 g', '500g', '44lbs', '2 t', '8 oz']) { const t = table('Quantity', 'Net weight', '10', w); expect(t.lines[0].netWeight, w).toBe(''); expect(t.issues.join(), w).toContain('inte i kilo'); expect(t.stated.netWeight, w).toBeUndefined() }
    for (const h of ['Net weight (g)', 'Net weight (lbs)', 'Net weight, g']) { const t = table('Quantity', h, '10', '500'); expect(t.lines[0].netWeight, h).toBe(''); expect(t.issues.join(), h).toContain('inte i kilo') }
    for (const [q, h] of [['Quantity (PCS)', 'Net weight (kg)'], ['Antal (st)', 'N.W. (KGS)'], ['Qty', 'Net weight']]) { const t = table(q, h, '10', '5'); expect(t.issues, h).toEqual([]); expect(t.lines[0].netWeight).toBe('5 kg') }
  })
  const place = (rows: (string | number)[][], X = [0.05, 0.25, 0.5, 0.65, 0.82]) => readRows(rows.flatMap(([page, ...r], i) => r.flatMap((s, j) => (s ? [{ str: String(s), x: X[j], y: 0.2 + i * 0.03, w: String(s).length * 0.008, h: 0.012, em: 0.016, page: Number(page) }] : []))))
  it('använder dokumentets slutsumma även när en tidigare summa stämmer med raderna', () => {
    const t = place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00'], [1, 'Total', '', '', '', '100.00'], [1, 'Grand total', '', '', '', '150.00']])
    expect(t.stated.amount).toBe('150.00')
    const d = asDoc({ type: 'invoice', fields: { quantity: '10 pcs', total: '150.00' }, boxes: {}, text: '', draft: false, lines: t.lines, reading: { issues: t.issues } })
    expect(rader([d])?.what).toContain('men dokumentet anger 150.00')
  })
  it('läser varje rad med enheten i sin egen sidas rubrik', () => {
    const t = place([[1, 'Item No', 'Description', 'Quantity (pcs)', 'Net weight (kg)'], [1, 'A-1', 'Mug', '10', '5'], [2, 'Item No', 'Description', 'Quantity (doz)', 'Net weight (lbs)'], [2, 'A-2', 'Cup', '20', '10']])
    expect(t.lines.map((l) => [l.article, l.quantity, l.netWeight])).toEqual([['A-1', '10 pcs', '5 kg'], ['A-2', '', '']])
    expect(t.issues.join()).toContain('Rad 2 (A-2): antalet anges i doz'); expect(t.issues.join()).toContain('Rad 2 (A-2): vikten anges inte i kilo')
  })
  it('läser inte om ett entydigt tal för att räkningen ska gå ihop', () => {
    const t = place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '4.125', '41250.00'], [1, 'Total', '', '', '', '41250.00']])
    expect(parseNumber(t.lines[0].unitPrice)).toBe(4.125)
    const d = asDoc({ type: 'invoice', fields: { quantity: '10 pcs', total: '41250.00' }, boxes: {}, text: '', draft: false, lines: t.lines, reading: { issues: t.issues } })
    expect(rader([d])?.what).toContain('men raden anger 41250.00')
  })
  it('behåller en summa som en människa har skrivit, även när dokumentet sparas igen', () => {
    const lines = [{ article: 'A-1', description: 'Mug', hsCode: '', origin: '', quantity: '10 pcs', unitPrice: '10.00', netWeight: '', amount: '100.00' }]
    const d = { ...asDoc({ type: 'invoice', fields: { currency: 'USD', total: '100.00 USD' }, boxes: {}, text: '', draft: false, lines, reading: { issues: [], derived: ['total'] } }), id: 'x2' }
    const st = useStore.getState(), now = () => useStore.getState().docsOf('egna-summa')[0]
    const save = (fields: DocRecord['fields'], rows = lines) => { const r = refreshTotals(fields, now(), rows); st.updateDocFields('egna-summa', 'x2', r.fields, 'invoice', rows, [], r.derived) }
    st.addDocs('egna-summa', [d])
    save(now().fields, [{ ...lines[0], amount: '110.00' }]); expect(parseNumber(now().fields.total)).toBe(110)
    save({ ...now().fields, total: '120.00 USD' }); expect(now().reading?.derived).not.toContain('total')
    save(now().fields); expect(now().fields.total).toBe('120.00 USD')
  })
  it('räknar med frakten även när slutsumman bara stämmer utan den', () => {
    const head = [1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], row = [1, 'A-1', 'Mug', '10', '10.00', '100.00'], freight = [1, '', 'Freight', '', '', '20.00'], total = (n: string) => [1, 'Grand total', '', '', '', n]
    const check = (rows: (string | number)[][]) => { const t = place(rows); return { t, f: rader([asDoc({ type: 'invoice', fields: { quantity: '10 pcs', total: t.stated.amount }, boxes: {}, text: '', draft: false, lines: t.lines, reading: { issues: t.issues, extra: t.extra } })]) } }
    expect(check([head, row, freight, total('100.00')]).f?.what).toContain('övriga poster till 20.00')
    expect(check([head, row, freight, total('120.00')]).f).toBeUndefined()
    expect(check([head, row, total('100.00'), freight]).f?.what).toContain('Freight (20.00) står efter summan 100.00')
    expect(check([head, row, total('100.00'), [1, '', 'VAT', '', '', '25.00']]).f).toBeUndefined()
  })
  it('behåller en vara vars beskrivning börjar med ett ord för summa', () => {
    const t = place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00'], [1, 'A-2', 'Total station', '2', '500.00', '1000.00'], [1, 'A-3', 'Cup', '10', '5.00', '50.00'], [1, 'Total', '', '22', '', '1150.00']])
    expect(t.lines.map((l) => [l.article, l.description, l.quantity])).toEqual([['A-1', 'Mug', '10 pcs'], ['A-2', 'Total station', '2 pcs'], ['A-3', 'Cup', '10 pcs']])
    expect(t.issues).toEqual([]); expect(t.stated).toMatchObject({ quantity: '22', amount: '1150.00' })
  })
  it('behåller minustecknet i en summa, hur det än är skrivet', () => {
    const sum = (...cells: string[]) => place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00'], [1, ...cells]]).stated.amount
    for (const x of ['-100.00', '\u2212100.00', '(100.00)', '100.00-', '-USD 100.00', 'USD -100.00', '-$100.00']) {
      expect(parseNumber(sum('Total', '', '', '', x)), x).toBe(-100); expect(parseNumber(sum(`Total: ${x}`)), `Total: ${x}`).toBe(-100)
    }
    for (const x of ['Total: 100.00', 'Total - 100.00', 'Total USD 100.00']) expect(parseNumber(sum(x)), x).toBe(100)
  })
  it('tar med frakten när totalbeloppet räknas ur raderna', () => {
    const rows = [['Item No', 'Description', 'Qty', 'Unit price', 'Amount'], ['A-1', 'Mug', '10', '10.00', '100.00'], ['', 'Freight', '', '', '20.00'], ['Total quantity', '', '10', '', '']], X = [0.05, 0.25, 0.5, 0.65, 0.82]
    const lines = rows.map((r, i) => ({ y: 0.2 + i * 0.03, items: r.flatMap((str, j) => (str ? [{ str, x: X[j], y: 0.2 + i * 0.03, w: str.length * 0.008, h: 0.012, em: 0.016, page: 1 }] : [])) }))
    const x = interpret({ text: 'COMMERCIAL INVOICE', lines } as unknown as Parameters<typeof interpret>[0], 'faktura.pdf')
    expect(parseNumber(x.fields.total)).toBe(120); expect(x.reading?.derived).toContain('total'); expect(rader([asDoc(x)])).toBeUndefined()
    expect(parseNumber(refreshTotals(x.fields, asDoc(x), x.lines!).fields.total)).toBe(120)
  })
  it('låter etiketten avgöra vad en ensam summa gäller', () => {
    const X = [0.05, 0.25, 0.5, 0.65, 0.82], head = [[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00'], [1, 'Grand total', '', '', '', '100.00']]
    for (const [label, k, v] of [['Total quantity: 10', 'quantity', '10'], ['Total qty: 10 pcs', 'quantity', '10 pcs'], ['Total net weight: 55 kg', 'netWeight', '55 kg'], ['Total gross weight: 60', 'grossWeight', '60'], ['Total packages: 4', 'packages', '4'], ['Total volume: 2.5', 'packages', undefined], ['Total weight: 60 kg', 'grossWeight', undefined]] as const)
      for (const at of [0, 4]) { const t = place([...head, [1, ...X.map((_, i) => (i === at ? label : ''))]]); expect(t.stated.amount, label).toBe('100.00'); expect(t.stated[k], label).toBe(v) }
    for (const label of ['Total: 100.00', 'Net total: 100.00', 'Total amount: 100.00']) expect(place([head[0], head[1], [1, label]]).stated.amount, label).toBe('100.00')
  })
  it('räknar "Total freight" som frakt och inte som dokumentets summa', () => {
    const head = [[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00']], row = (a: string, n: string) => [1, a, '', '', '', n]
    const run = (...rows: (string | number)[][]) => { const t = place([...head, ...rows]); return [t.extra, t.stated.amount, t.issues.length] }
    for (const x of ['Total freight', 'Total VAT', 'Summa moms', 'Total amount of freight']) { expect(run(row(x, '20.00'), row('Grand total', '120.00')), x).toEqual([20, '120.00', 0]); expect(run([1, `${x}: 20.00`], row('Grand total', '120.00')), x).toEqual([20, '120.00', 0]) }
    expect(run(row('Total discount', '20.00'), row('Grand total', '80.00'))).toEqual([-20, '80.00', 0])
    expect(run(row('Freight', '15.00'), row('Insurance', '5.00'), row('Total freight and insurance', '20.00'), row('Grand total', '120.00'))).toEqual([20, '120.00', 0])
    expect(run(row('Freight', '15.00'), row('Insurance', '5.00'), row('Total freight and insurance', '20.00'), row('Total shipping and insurance', '20.00'), row('Grand total', '120.00'))).toEqual([20, '120.00', 0])
    expect(run(row('Freight', '20.00'), row('Total VAT', '20.00'), row('Grand total', '140.00'))).toEqual([40, '140.00', 0])
    expect(run(row('VAT', '25.00'), row('Total incl. VAT', '125.00'))).toEqual([25, '125.00', 0])
  })
  it('föreslår ett totalbelopp som innehåller frakten', () => {
    const d = asDoc({ type: 'invoice', fields: { quantity: '10 pcs', unitPrice: '10.00', total: '130.00 USD', currency: 'USD' }, boxes: {}, text: '', draft: false, reading: { issues: [], extra: 20 } })
    const lines = [{ article: 'A-1', description: 'Mug', hsCode: '', origin: '', quantity: '10 pcs', unitPrice: '10.00', netWeight: '', amount: '100.00' }]
    const f = reviewDocuments({ docs: [d], products: [], required: [] }).findings.find((x) => x.code === 'BELOPP')!
    expect(f.fix?.[0].value).toBe('120.00 USD'); expect(f.what).toContain('(20.00) blir det 120.00')
    // Rättelsen går samma väg som i appen, och varans eget belopp ska vara orört
    const fixed = patchDoc({ ...d, lines }, { total: f.fix![0].value })
    expect(fixed.lines![0].amount).toBe('100.00'); expect(rader([fixed])).toBeUndefined()
    expect(reviewDocuments({ docs: [fixed], products: [], required: [] }).findings.some((x) => x.code === 'BELOPP')).toBe(false)
  })
  it('använder enheten i summans egen etikett', () => {
    const run = (...foot: string[][]) => place([[1, 'Item No', 'Description', 'Qty', 'Net weight (kg)'], [1, 'A-1', 'Mug', '10', '10'], ...foot.map((r) => [1, ...r])])
    for (const r of [['Total net weight (lbs)', '', '', '10'], ['Total net weight (lbs): 10']]) { const t = run(r); expect(t.stated.netWeight).toBeUndefined(); expect(t.issues.join()).toContain('annan enhet än kilo') }
    const q = run(['Total quantity (doz)', '', '10', '']); expect(q.stated.quantity).toBeUndefined(); expect(q.issues.join()).toContain('annan enhet än styck')
    for (const r of [['Total net weight (kg)', '', '', '10'], ['Total', '', '10', '10'], ['Total net weight', '', '', '10']]) { const t = run(r); expect(t.stated.netWeight).toBe('10'); expect(t.issues).toEqual([]) }
    const both = run(['Total net weight (kg): 10'], ['Total net weight (lbs): 22']); expect(both.stated.netWeight).toBe('10'); expect(both.issues).toEqual([])
  })
  it('räknar inte in moms som redan ingår i priserna', () => {
    const run = (label: string, total: string, name = 'Grand total') => { const t = place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10.00', '100.00'], [1, '', label, '', '', '20.00'], [1, name, '', '', '', total]]); return [t.extra, t.stated.amount] }
    for (const x of ['VAT included', 'VAT (included)', 'VAT 25% incl.', 'Moms ingår', 'Varav moms', 'Moms (inkl.)']) expect(run(x, '100.00'), x).toEqual([0, '100.00'])
    for (const x of ['VAT', 'VAT not included', 'Freight incl. insurance']) expect(run(x, '120.00'), x).toEqual([20, '120.00'])
    expect(run('VAT', '120.00', 'Total VAT included')).toEqual([20, '120.00'])
  })
  it('varnar för en avgift som kan läsas på två sätt', () => {
    const run = (freight: string, ...foot: string[]) => place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', '10', '100'], [1, 'Freight', '', '', '', freight], [1, ...foot]]).issues
    expect(run('1.250', 'Total quantity', '', '10', '', '').join()).toContain('Freight: 1.250 kan läsas både')
    expect(run('1.250', 'Total', '', '', '', '1350')).toEqual([])
    expect(run('1250', 'Total quantity', '', '10', '', '')).toEqual([])
  })
  it('behåller varningen för en osäker avgift tills någon har skrivit beloppet', () => {
    const lines = [{ article: 'A-1', description: 'Mug', hsCode: '', origin: '', quantity: '10 pcs', unitPrice: '10', netWeight: '', amount: '100' }], issues = ['Freight: 1.250 kan läsas både som decimaltal och som tusental.']
    const d = { ...asDoc({ type: 'invoice', fields: { quantity: '10 pcs', unitPrice: '10', total: '1,350.00' }, boxes: {}, text: '', draft: false, lines, reading: { issues, extra: 1250, derived: ['total'] } }), id: 'x3' }
    const st = useStore.getState(), now = () => useStore.getState().docsOf('egna-avgift')[0]
    const save = (extra: number, confirmed: boolean) => { const r = refreshTotals(now().fields, now(), lines, extra); st.updateDocFields('egna-avgift', 'x3', r.fields, 'invoice', lines, openIssues(now().reading!.issues, lines, confirmed), r.derived, extra) }
    st.addDocs('egna-avgift', [d])
    save(1250, false); expect(now().reading).toMatchObject({ issues, confirmed: false }); expect(rader([now()])).toBeDefined()
    save(1.25, true); expect(parseNumber(now().fields.total)).toBe(101.25); expect(now().reading).toMatchObject({ issues: [], extra: 1.25 }); expect(rader([now()])).toBeUndefined()
  })
  it('varnar när räkningen går ihop på två sätt', () => {
    const run = (price: string, amount: string) => place([[1, 'Item No', 'Description', 'Qty', 'Unit price', 'Amount'], [1, 'A-1', 'Mug', '10', price, amount], [1, 'Total quantity', '', '10', '', '']]).issues.join()
    expect(run('1.250', '12.500')).toContain('1.250 kan läsas både'); expect(run('1.250', '12500')).toBe(''); expect(run('1.250', '12.50')).toBe('')
  })
  it('varnar för tal som saknas i en rad även efter att uppgifterna har sparats', () => {
    const l = (article: string, amount: string) => ({ article, description: 'Mug', hsCode: '', origin: '', quantity: '10 pcs', unitPrice: '10.00', netWeight: '', amount }), was = ['Rad 2 (A-2): beloppet kunde inte läsas.']
    const once = openIssues(was, [l('A-1', '100.00'), l('A-2', '')], true)
    expect(once).toEqual(['Rad 2 (A-2): beloppet saknas.']); expect(openIssues(once, [l('A-1', '100.00'), l('A-2', '')], true)).toEqual(once)
    expect(openIssues(once, [l('A-2', '')], true)).toEqual(['Rad 1 (A-2): beloppet saknas.'])
    expect(openIssues(once, [l('A-1', '100.00'), l('A-2', '50.00')], true)).toEqual([])
  })
  it('låter varje tal som varningarna gäller gå att fylla i', () => {
    const l = (netWeight: string) => ({ article: 'A-1', description: 'Mug', hsCode: '', origin: '', quantity: '10 pcs', unitPrice: '10', netWeight, amount: '100' })
    expect(rowColumns('invoice', [], [l('5 kg'), l('')])).toContain('netWeight'); expect(rowColumns('invoice', ['Rad 1 (A-1): nettovikten saknas.'], [l('')])).toContain('netWeight')
    expect(rowColumns('invoice', [], [l('')])).toEqual(LINE_FIELDS.invoice); expect(rowColumns('packing', [], [l('5 kg')])).toEqual([...LINE_FIELDS.packing!, 'unitPrice', 'amount']); expect(rowColumns('bl', [], [])).toBeUndefined()
  })
  it('tolkar rubriker och tal', () => {
    for (const [t, k] of [['Total qty', 'quantity'], ['QTY/CTN', 'other'], ['Total price', 'amount'], ['Unit Price (USD)', 'unitPrice'], ['N.W. (KGS)', 'netWeight'], ['Unit weight', 'other'], ['Commodity code', 'hsCode'], ['Antal kolli', 'packages'], ['Artikelnr', 'article'], ['Item description', 'description']]) expect(columnKind(t), t).toBe(k)
    expect(readNumber('1.234', '.')).toBe(1.234); expect(readNumber('1.234', ',')).toBe(1234); expect(readNumber('USD 12,500.00', '.')).toBe(12500); expect(parseNumber(plain(1.234))).toBe(1.234)
  })
})
