import { country, tariff } from '@/data/nomenclature'
import { codeExists } from '@/data/tulldata'
import { party } from '@/data/parties'
import type { Product } from '@/data/types'
import { code as fmt, num1 } from '@/lib/format'
import type { Answers, Classification, Profile } from './classify'

/**
 * Förklaringen till ett klassificeringsförslag. Allt härleds ur underlaget och regelträdet.
 * Inga källor, beslut eller säkerhetsnivåer läggs till här. Saknas en lydelse i demoutdraget
 * blir texten null och gränssnittet säger det.
 */
export type Origin = 'bild' | 'register' | 'användare' | 'underlag'
export interface Property { label: string; value: string; origin: Origin }
export interface Level { name: 'Kapitel' | 'Rubrik' | 'HS-undernummer' | 'KN-nummer' | 'TARIC-nummer'; digits: number; code: string | null; text: string | null; why: string[]; pending?: string }
export interface Explanation {
  properties: Property[]
  levels: Level[]
  general: string[]
  rejected: { code: string; text: string | null; why: string }[]
  missing: string[]
  sources: { label: string; url?: string }[]
}
export interface ExplainInput {
  profile: Profile; answers: Answers; detected: string[]; assumed: string[]
  /** Bilden är en av demons exempelbilder, där egenskaperna är inlagda i förväg. */
  imageKnown: boolean
  /** Användaren har laddat upp en egen bild, som demon inte tolkar. */
  ownImage: boolean
  /** Produkten fanns i registret innan analysen. */
  product?: Product | null
  ctx: { direction: 'Import' | 'Export'; origin: string; category: string; material: string; usage: string }
  result: Classification
  override?: { code: string; reason: string }
}

/** Förkortade lydelser för de kapitel och rubriker som demons varugrupper använder. */
export const CHAPTERS: Record<string, string> = {
  '39': 'Plaster och plastvaror', '40': 'Gummi och gummivaror', '42': 'Lädervaror, reseffekter, handväskor och liknande artiklar', '48': 'Papper och papp samt varor av papper eller papp',
  '61': 'Kläder och tillbehör till kläder, av trikå', '62': 'Kläder och tillbehör till kläder, av annan textilvara än trikå', '63': 'Andra konfektionerade textilvaror', '64': 'Skodon och delar till skodon', '65': 'Huvudbonader', '69': 'Keramiska produkter',
  '73': 'Varor av järn eller stål', '76': 'Aluminium och varor av aluminium', '82': 'Verktyg, redskap, knivar, skedar och gafflar av oädel metall', '84': 'Maskiner och apparater samt mekaniska redskap', '85': 'Elektriska maskiner och apparater, elektrisk materiel',
  '90': 'Optiska instrument och apparater', '94': 'Möbler, sängkläder och belysningsarmatur', '95': 'Leksaker, spel och sportartiklar', '96': 'Diverse varor',
}
export const HEADINGS: Record<string, string> = {
  '3923': 'Artiklar för transport eller förpackning av varor, av plast', '3924': 'Bords- och köksartiklar samt andra hushållsartiklar, av plast', '3926': 'Andra varor av plast', '4015': 'Kläder och tillbehör till kläder, av mjukgummi', '4202': 'Koffertar, väskor, fodral och liknande artiklar', '4203': 'Kläder och tillbehör till kläder, av läder',
  '4819': 'Kartonger, askar, lådor och säckar av papper eller papp', '4820': 'Anteckningsböcker, block, pärmar och liknande artiklar', '6109': 'T-tröjor och undertröjor, av trikå', '6110': 'Tröjor, pullovrar, koftor och västar, av trikå', '6116': 'Handskar och vantar, av trikå', '6205': 'Skjortor för män eller pojkar',
  '6211': 'Träningsoveraller, skiddräkter, baddräkter och andra kläder', '6302': 'Sänglinne, bordslinne och handdukar', '6403': 'Skodon med överdelar av läder', '6506': 'Andra huvudbonader', '6911': 'Bords- och köksartiklar av porslin', '7323': 'Bords-, köks- och andra hushållsartiklar av järn eller stål', '7326': 'Andra varor av järn eller stål',
  '7615': 'Bords-, köks- och andra hushållsartiklar av aluminium', '7616': 'Andra varor av aluminium', '8203': 'Filar, tänger, plåtsaxar och liknande handverktyg', '8204': 'Skruvnycklar', '8205': 'Handverktyg som inte nämns någon annanstans', '8467': 'Handverktyg med inbyggd motor', '8471': 'Maskiner för automatisk databehandling',
  '8513': 'Bärbara elektriska lampor med egen energikälla', '8517': 'Telefonapparater och annan utrustning för överföring av tal, bilder eller data', '8518': 'Mikrofoner, högtalare, hörlurar och förstärkare', '8528': 'Monitorer, projektorer och televisionsmottagare', '9004': 'Glasögon och liknande artiklar',
  '9401': 'Sittmöbler', '9402': 'Möbler för medicinskt, kirurgiskt, dentalt eller veterinärt bruk', '9403': 'Andra möbler', '9405': 'Belysningsarmatur och andra belysningsartiklar', '9506': 'Redskap för gymnastik, idrott och sport', '9608': 'Kulpennor, filtpennor och reservoarpennor', '9617': 'Termosflaskor och andra termoskärl',
}

/** Lägger ett skäl på den djupaste nivå i taxan som det nämner. Skäl utan kodhänvisning blir allmänna. */
function levelOf(reason: string): Level['name'] | null {
  if (/\b\d{4} \d{2} \d{2}\b|KN-siffr/.test(reason)) return 'KN-nummer'
  if (/\b\d{4} \d{2}\b/.test(reason)) return 'HS-undernummer'
  if (/rubrik(en)? \d{4}|\bnr \d{4}/i.test(reason)) return 'Rubrik'
  if (/kapitel \d{2}/i.test(reason)) return 'Kapitel'
  return null
}

export function explain(i: ExplainInput): Explanation {
  const { profile: p, result: r, product } = i
  const properties: Property[] = []
  if (i.imageKnown) for (const h of p.hotspots) properties.push({ label: 'Syns på bilden', value: h.label, origin: 'bild' })
  if (product) {
    properties.push({ label: 'Artikelnummer', value: product.sku, origin: 'register' }, { label: 'Kategori', value: product.category, origin: 'register' })
    if (product.material) properties.push({ label: 'Material', value: product.material, origin: 'register' })
    if (product.origin) properties.push({ label: 'Ursprungsland', value: country(product.origin), origin: 'register' })
    properties.push({ label: 'Vikt per enhet', value: `${num1(product.weight)} kg`, origin: 'register' }, { label: 'Leverantör', value: party(product.supplierId).name, origin: 'register' })
  } else {
    if (i.ctx.category) properties.push({ label: 'Kategori', value: i.ctx.category, origin: 'underlag' })
    if (i.ctx.material) properties.push({ label: 'Material', value: i.ctx.material, origin: 'underlag' })
    if (i.ctx.origin) properties.push({ label: 'Ursprungsland', value: country(i.ctx.origin), origin: 'underlag' })
  }
  for (const q of p.questions) {
    const v = i.answers[q.id]
    if (!v || i.assumed.includes(q.id)) continue
    properties.push({ label: q.text, value: v, origin: i.detected.includes(q.id) ? (product ? 'register' : 'underlag') : 'användare' })
  }

  const final = i.override?.code ?? r.taric ?? r.code
  const by = new Map<Level['name'], string[]>(), general: string[] = []
  for (const reason of r.reasons) { const l = i.override ? null : levelOf(reason); if (l) by.set(l, [...(by.get(l) ?? []), reason]); else general.push(reason) }
  if (i.override) general.unshift(`Koden är vald manuellt. Motivering: ${i.override.reason}`)
  const levels: Level[] = []
  if (final) {
    const kn = final.slice(0, 8), t = tariff(final)
    levels.push({ name: 'Kapitel', digits: 2, code: final.slice(0, 2), text: CHAPTERS[final.slice(0, 2)] ?? null, why: by.get('Kapitel') ?? [] })
    levels.push({ name: 'Rubrik', digits: 4, code: final.slice(0, 4), text: HEADINGS[final.slice(0, 4)] ?? null, why: by.get('Rubrik') ?? [] })
    levels.push({ name: 'HS-undernummer', digits: 6, code: final.slice(0, 6), text: null, why: by.get('HS-undernummer') ?? [] })
    levels.push({ name: 'KN-nummer', digits: 8, code: kn, text: t?.text ?? null, why: [...(by.get('KN-nummer') ?? []), ...(kn.endsWith('00') && !by.get('KN-nummer') ? ['HS-undernumret är inte uppdelat vidare i KN. De två sista siffrorna är därför 00.'] : [])] })
    levels.push(i.ctx.direction === 'Export'
      ? { name: 'TARIC-nummer', digits: 10, code: null, text: null, why: [], pending: 'TARIC används vid import till EU och gäller inte export.' }
      : final.length === 10
        ? { name: 'TARIC-nummer', digits: 10, code: final, text: t?.simulated ? t.text : null, why: [t?.simulated ? 'Numret är påhittat för demons regelscenario.' : codeExists(final) ? 'Numret finns i den officiella nomenklaturen. Att varan hör dit behöver en människa bedöma.' : 'De två sista siffrorna kommer från demons kodutdrag och ska kontrolleras i Tulltaxan.'] }
        : { name: 'TARIC-nummer', digits: 10, code: null, text: null, why: [], pending: 'De två sista siffrorna ingår inte i demoutdraget. De fastställs i Tulltaxan.' })
  }

  const rejected = r.alternatives.filter((a) => a.code !== final?.slice(0, a.code.length)).map((a) => ({ code: a.code, text: tariff(a.code)?.text ?? null, why: `Gäller bara ${a.when}. Det stämmer inte med underlaget.` }))

  const missing: string[] = []
  if (!final) missing.push('Underlaget räcker inte för att föreslå en varukod.')
  if (r.specialist) missing.push(r.specialist)
  for (const q of p.questions) {
    if (i.assumed.includes(q.id)) missing.push(`Följdfrågan "${q.text}" är inte besvarad. Analysen antog svaret ${i.answers[q.id].toLowerCase()}.`)
    else if (!i.answers[q.id]) missing.push(`Följdfrågan "${q.text}" är inte besvarad.`)
  }
  if (i.ownImage && !i.imageKnown) missing.push('Bilden är inte tolkad. Produkttypen valdes av användaren.')
  if (!(product?.material ?? i.ctx.material)) missing.push('Material är inte angivet.')
  for (const n of r.notes) if (/TARIC|tullsats/i.test(n)) missing.push(n)
  if (final && tariff(final) === undefined) missing.push('Koden finns inte i demoutdraget. Lydelsen måste kontrolleras i Tulltaxan.')
  missing.push('Det finns inget bindande klassificeringsbesked (BKB) registrerat för produkten.')

  return { properties, levels, general, rejected, missing, sources: r.sources }
}
export const levelCode = (l: Level) => (l.code ? (l.digits <= 4 ? l.code : fmt(l.code)) : null)
