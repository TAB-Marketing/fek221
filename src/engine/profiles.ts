import { FAMILIES, FAMILY } from '@/data/products'
import { tariff } from '@/data/nomenclature'
import { PROFILES, type Profile } from './classify'

/** Övriga varugrupper i registret får en enklare profil: känd kod för gruppen, men lägre säkerhet och färre frågor. */
const cache = new Map<string, Profile>()
export function profileFor(id: string): Profile {
  const p = PROFILES.find((x) => x.id === id)
  if (p) return p
  const hit = cache.get(id)
  if (hit) return hit
  const f = FAMILY.get(id.replace('fam:', '')) ?? FAMILIES[0]
  const made: Profile = {
    id, name: f.name, image: '', sku: '', family: f.id, category: f.category, material: f.materials[0], usage: f.usage, origin: 'CN', supplierId: f.suppliers[0], weight: f.weight[0], price: f.price[0], description: f.name, keywords: new RegExp(f.name, 'i'), hotspots: [],
    questions: [{ id: 'mat', text: 'Vilket material består produkten huvudsakligen av?', options: [...f.materials, 'Annat material'], why: 'Materialet avgör ofta vilken rubrik som gäller.', detect: f.materials.map((m) => [new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), m] as [RegExp, string]) }],
    preset: { mat: f.materials[0] }, restrictions: ['Ingen särskild importrestriktion ingår i demodatan.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument'],
    resolve: (a) => a.mat === 'Annat material'
      ? { code: null, confidence: 30, alternatives: [{ code: f.code, when: `om materialet är ${f.materials[0].toLowerCase()}` }], reasons: ['Materialet avviker från det som varugruppen normalt består av.'], specialist: 'Ange materialet närmare så att en specialist kan bedöma koden.' }
      : { code: f.code, confidence: 82, alternatives: f.alt[0] !== f.code ? [{ code: f.alt[0], when: 'om material eller funktion skiljer sig från det angivna' }] : [], reasons: [`Varugruppen ${f.name.toLowerCase()} hör till rubrik ${f.code.slice(0, 4)}.`, `Materialet ${a.mat.toLowerCase()} stämmer med lydelsen: ${tariff(f.code)?.text.toLowerCase()}.`] },
  }
  cache.set(id, made)
  return made
}
