// npm run tulldata -- "Duties Import 01-99.xlsx" ["Nomenclature EN.xlsx" ["Geographical areas composition.xlsx" "Measure exclusions.xlsx"]]
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const [duties, nomenclature, areasFile, exclusionsFile] = process.argv.slice(2)
if (!duties) { console.error('Ange sökvägen till Duties Import 01-99.xlsx, och gärna Nomenclature EN.xlsx.'); process.exit(1) }
// Utan undantagen skulle länder som är undantagna från en förmån visas som berättigade
if (areasFile && !exclusionsFile) { console.error('Landgrupperna kräver också Measure exclusions.xlsx.'); process.exit(1) }
const root = fileURLToPath(new URL('../..', import.meta.url))
const { module: t } = await runnerImport('/scripts/tulldata/taric.ts', { root, configFile: false, resolve: { alias: { '@': `${root}src` } } })
const d = readFileSync(duties), n = nomenclature ? readFileSync(nomenclature) : null
const a = areasFile ? readFileSync(areasFile) : null, groups = a ? t.readAreas(t.readSheet(a)) : {}
const measures = t.readDuties(t.readSheet(d), undefined, groups), exclusions = a ? t.readExclusions(t.readSheet(readFileSync(exclusionsFile)), measures) : []
const areas = Object.fromEntries(Object.entries(groups).filter(([id]) => measures.some((m) => m[3] === id)))
const codes = n ? t.readNomenclature(t.readSheet(n)) : {}
const source = {
  name: 'TARIC, Europeiska kommissionen', url: 'https://circabc.europa.eu/w/browse/0e5f18c2-4b2f-42e9-aed4-dfe50ae1263b', file: basename(duties), fileDate: t.fileDate(d), imported: new Date().toISOString().slice(0, 10),
  nomenclature: n ? { file: basename(nomenclature), fileDate: t.fileDate(n) } : null,
  areas: a ? { file: basename(areasFile), fileDate: t.fileDate(a), exclusions: basename(exclusionsFile) } : null,
}
writeFileSync(`${root}src/data/tulldata.json`, `{ "source": ${JSON.stringify(source)}, "measures": [\n${measures.map((m) => JSON.stringify(m)).join(',\n')}\n], "codes": ${JSON.stringify(codes)},\n"areas": ${JSON.stringify(areas)}, "exclusions": ${JSON.stringify(exclusions)} }\n`)
console.log(`${measures.length} åtgärder och ${Object.keys(codes).length} varukoder är inlästa, med ${Object.keys(areas).length} landgrupper och ${exclusions.length} undantag. Kör npm test och bygg om.`)
