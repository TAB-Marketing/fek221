import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { TARIFF, tariff } from '@/data/nomenclature'
import { codeExists, covers, originMeasures, preferences, rateFor, TARIFF_DATA, type TariffData } from '@/data/tulldata'
import { classify, profile } from '@/engine/classify'
import { rateLabel } from '@/lib/rate'
import { fileDate, readAreas, readDuties, readExclusions, readNomenclature, readSheet, toIso } from '../scripts/tulldata/taric'

/** Påhittade rader i kommissionens kolumnordning. De prövar inläsningen och är inte tullsatser. */
const HEAD = ['Goods code', 'Add code', 'Order No.', 'Start date', 'End date', 'RED_IND', 'Origin', 'Measure type', 'Legal base', 'Duty', 'Origin code', 'Meas. type code']
const row = (code: string, start: string, end: string, origin: string, type: string, duty: string, legal = 'R0001/26', add = '') => [code, add, '', start, end, '', '', '', legal, duty, origin, type]
const ROWS = [
  HEAD,
  row('9401390000', '01-01-2026', '', '1011', '103', '1.500 %'),
  row('9617000000', '01-01-2020', '31-12-2025', '1011', '103', '9.000 %'), row('9617000000', '01-01-2026', '31-12-2026', '1011', '103', '8.000 %'),
  row('9405423910', '01-01-2026', '', '1011', '103', '1.000 %'), row('9405423990', '01-01-2026', '', '1011', '103', '2.000 %'),
  row('6403000000', '01-01-2026', '', '1011', '103', '5.000 % MAX 2.000 EUR/p/st'),
  row('9401390000', '01-01-2026', '', 'CN', '552', '10.000 %', 'R0002/26', 'A001'), row('9401390000', '01-01-2026', '', 'CN', '552', '20.000 %', 'R0002/26', 'A999'),
  row('9401390000', '01-01-2026', '', 'VN', '142', '0.000 %', 'D0003/26'), row('0101210000', '01-01-2026', '', '1011', '103', '0.000 %'),
]
const xlsx = (rows: string[][]) => {
  const all = [...new Set(rows.flat())]
  return zipSync({
    'xl/sharedStrings.xml': strToU8(`<sst>${all.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${rows.map((r, n) => `<row r="${n + 1}">${r.map((c, i) => (c ? `<c r="${String.fromCharCode(65 + i)}${n + 1}" t="s"><v>${all.indexOf(c)}</v></c>` : `<c r="${String.fromCharCode(65 + i)}${n + 1}"/>`)).join('')}</row>`).join('')}</sheetData></worksheet>`),
    'docProps/core.xml': strToU8('<cp:coreProperties><dcterms:created xsi:type="dcterms:W3CDTF">2020-01-01T08:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-01T08:00:00Z</dcterms:modified></cp:coreProperties>'),
  })
}
const data: TariffData = {
  source: { name: 'Test', url: '', file: 'test.xlsx', fileDate: '2026-12-01', imported: '2026-12-23', nomenclature: { file: 'n.xlsx', fileDate: null } },
  measures: readDuties(readSheet(xlsx(ROWS))),
  codes: readNomenclature([['Goods code', 'Start date'], ['9401390000 80', '01-01-2022', '', 'EN', '6', '- -', 'Other'], ['9617000000 80', '01-01-1972', '31-12-2026', 'EN', '4', '-', 'Vacuum flasks'], ['9405423990 80', '01-01-2022', '', 'EN', '10', '- - -', 'Other'], ['9401390000 10', '01-01-2022', '', 'EN', '6', '', 'Rubrikrad']]),
}

describe('tulldata med källa', () => {
  it('läser TARIC-filen och behåller bara registrets koder', () => {
    expect(data.measures).toHaveLength(9)
    expect(data.measures[0]).toEqual(['9401390000', '2026-01-01', null, '1011', '103', '1.500 %', 'R0001/26', ''])
    expect(fileDate(xlsx(ROWS))).toBe('2026-12-01')
  })
  it('väljer den sats som gäller på datumet', () => {
    expect(rateFor('9617000000', '2026-12-22', data)).toMatchObject({ status: 'official', duty: 8, end: '2026-12-31' })
    expect(rateFor('9617000000', '2025-12-22', data)).toMatchObject({ duty: 9 })
    expect(rateFor('9617000000', '2027-01-01', data)).toEqual({ status: 'missing', duty: null })
  })
  it('gissar inte när satsen beror på TARIC-numret eller inte är en procentsats', () => {
    expect(rateFor('94054239', '2026-12-22', data)).toEqual({ status: 'varies', duty: null, text: '1 % eller 2 %' })
    expect(rateFor('9405423990', '2026-12-22', data)).toMatchObject({ status: 'official', duty: 2 })
    expect(rateFor('64039996', '2026-12-22', data)).toMatchObject({ status: 'official', duty: null, text: '5.000 % MAX 2.000 EUR/p/st' })
  })
  it('visar tilläggstullar för just ursprungslandet', () => {
    expect(originMeasures('94013900', 'CN', '2026-12-22', data)).toMatchObject([{ type: '552', text: '2 olika satser, beror på tillverkare eller TARIC-nummer', legal: 'R0002/26' }])
    expect(originMeasures('94013900', 'IN', '2026-12-22', data)).toEqual([])
  })
  it('visar en förmån som möjlig när landet ingår i landgruppen och inte är undantaget', () => {
    const areas = readAreas([['Country group'], ['2020', '01-01-1984', 'EN', '', 'GSP', 'IN', 'IN', 'India', '01-01-1984'], ['2020', '01-01-1984', 'EN', '', 'GSP', 'VN', 'VN', 'Viet Nam', '01-01-1984', '31-12-2020'], ['1011', '01-01-1984', 'EN', '', 'ERGA OMNES', 'IN', 'IN', 'India', '01-01-1984']])
    const gsp = (code: string, duty: string) => row(code, '01-01-2026', '31-12-2026', '2020', '142', duty, 'R0004/26')
    const measures = readDuties([...ROWS, gsp('9617000000', '3.000 %'), gsp('9401390000', '0.000 %'), gsp('9405423900', '0.000 %'), gsp('6403999610', '1.000 %')], undefined, areas)
    const exclusions = readExclusions([['Goods code'], ['9405423900', '', '', '01-01-2026', '31-12-2026', 'GSP', 'Tariff preference', 'India', '2020', '142', 'IN'], ['9617000000', '', '', '01-01-2025', '31-12-2025', 'GSP', 'Tariff preference', 'India', '2020', '142', 'IN']], measures)
    const d = { ...data, measures, areas, exclusions }, on = '2026-12-22'
    expect(Object.keys(areas)).toEqual(['2020'])
    expect(exclusions).toHaveLength(1)
    expect(preferences('9617000000', 'IN', on, d)).toMatchObject({ possible: [{ name: 'GSP, allmän ordning', text: '3 %', lower: true, end: '2026-12-31', codes: [] }], excluded: [] })
    expect(preferences('9617000000', 'VN', on, d).possible).toEqual([])
    expect(preferences('9617000000', 'CN', on, d)).toEqual({ possible: [], excluded: [] })
    expect(preferences('9405423990', 'IN', on, d)).toEqual({ possible: [], excluded: ['GSP, allmän ordning'] })
    expect(preferences('94013900', 'VN', on, d).possible).toMatchObject([{ name: null, text: '0 %', lower: true }])
    expect(preferences('64039996', 'IN', on, d).possible).toMatchObject([{ lower: null, codes: ['6403999610'] }])
    expect(preferences('9617000000', 'IN', '2027-01-01', d).possible).toEqual([])
    expect(() => readExclusions([['9617000000', '', '', '01-01-2026', '', 'GSP', '', 'IN', '2020', '142', 'India']], measures)).toThrow(/landskod/)
  })
  it('läser rätt förmåner ur de riktiga filerna', () => {
    if (!TARIFF_DATA.source?.areas) return
    expect(preferences('61091000', 'IN').possible).toMatchObject([{ text: '9,6 %', lower: true }])
    expect(preferences('69111000', 'IN')).toEqual({ possible: [], excluded: ['GSP, allmän ordning'] })
    expect(preferences('61091000', 'BD').possible).toMatchObject([{ name: 'GSP, Allt utom vapen (EBA)', text: '0 %' }])
    expect(preferences('69111000', 'TR').possible).toMatchObject([{ type: '106', text: '0 %' }])
    expect(preferences('69111000', 'CN')).toEqual({ possible: [], excluded: [] })
    expect(preferences('9401390000', 'VN').possible).toMatchObject([{ lower: false }])
    expect(preferences('94013000', 'VN').possible).toEqual([])
  })
  it('kontrollerar att koden finns på datumet', () => {
    expect(codeExists('94013900', '2027-01-01', data)).toBe(true)
    expect(codeExists('96170000', '2027-01-01', data)).toBe(false)
    expect(codeExists('94054239', '2026-12-22', data)).toBe(true)
    expect(codeExists('9405423910', '2026-12-22', data)).toBe(false)
    expect(codeExists('94013000', '2026-12-22', data)).toBe(false)
    expect(codeExists('01012100', '2026-12-22', data)).toBeNull()
    expect(codeExists('94013900', '2026-12-22', { ...data, source: { ...data.source!, nomenclature: null } })).toBeNull()
  })
  it('ger klassificeringen satsen för det TARIC-nummer som föreslås', () => {
    const before = { ...TARIFF_DATA }, led = profile('led')!
    Object.assign(TARIFF_DATA, data)
    try { expect(classify(led, led.preset, { direction: 'Import', origin: 'CN', from: 'CN', to: 'SE' })).toMatchObject({ taric: '9405423990', duty: 2 }) }
    finally { Object.assign(TARIFF_DATA, before) }
  })
  it('har en officiell sats för alla gällande koder i registret', () => {
    if (!TARIFF_DATA.source) return
    for (const [c, l] of Object.entries(TARIFF)) {
      if (l.simulated || l.retired) continue
      expect(tariff(l.taric ?? c)!.rate.status, c).toBe('official')
      expect(codeExists(l.taric ?? c), c).toBe(true)
    }
    expect(tariff('94013000')!.rate.status).toBe('missing')
    expect(tariff('82054000')!.duty).toBe(3.7)
  })
  it('stoppar fel fil och okända datum', () => {
    expect(() => readDuties([HEAD, ['a', 'b'], ['c']])).toThrow(/Duties Import/)
    expect(() => toIso('1 jan 26')).toThrow(/datumformat/)
    expect(toIso('46023')).toBe('2026-01-01')
    expect(covers('9403000000', '94031051')).toBe(true)
    expect(covers('9403100000', '94033011')).toBe(false)
  })
  it('kallar aldrig en sats verifierad utan källa', () => {
    for (const c of Object.keys(TARIFF)) {
      const t = tariff(c)!
      if (t.simulated) expect(t.rate.status).toBe('simulated')
      else if (!TARIFF_DATA.source) { expect(t.rate.status).toBe('unverified'); expect(rateLabel(c)).toBe('Sats ej verifierad') }
      else if (t.rate.status === 'official') { expect(t.duty).toBe(t.rate.duty); expect(t.rate.start).toMatch(/^\d{4}-/) }
    }
  })
})
