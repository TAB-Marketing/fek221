// npm run tulldata -- "Duties Import 01-99.xlsx" ["Nomenclature EN.xlsx"]
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const [duties, nomenclature] = process.argv.slice(2)
if (!duties) { console.error('Ange sökvägen till Duties Import 01-99.xlsx, och gärna Nomenclature EN.xlsx.'); process.exit(1) }
const root = fileURLToPath(new URL('../..', import.meta.url))
const { module: t } = await runnerImport('/scripts/tulldata/taric.ts', { root, configFile: false, resolve: { alias: { '@': `${root}src` } } })
const d = readFileSync(duties), n = nomenclature ? readFileSync(nomenclature) : null
const measures = t.readDuties(t.readSheet(d)), codes = n ? t.readNomenclature(t.readSheet(n)) : {}
const source = {
  name: 'TARIC, Europeiska kommissionen', url: 'https://circabc.europa.eu/w/browse/0e5f18c2-4b2f-42e9-aed4-dfe50ae1263b', file: basename(duties), fileDate: t.fileDate(d), imported: new Date().toISOString().slice(0, 10),
  nomenclature: n ? { file: basename(nomenclature), fileDate: t.fileDate(n) } : null,
}
writeFileSync(`${root}src/data/tulldata.json`, `{ "source": ${JSON.stringify(source)}, "measures": [\n${measures.map((m) => JSON.stringify(m)).join(',\n')}\n], "codes": ${JSON.stringify(codes)} }\n`)
console.log(`${measures.length} åtgärder och ${Object.keys(codes).length} varukoder är inlästa. Kör npm test och bygg om.`)
