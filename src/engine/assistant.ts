import { country, COUNTRIES, kn8, tariff } from '@/data/nomenclature'
import { savedHours, TIME_MODEL, type Day } from '@/data/analytics'
import { affects } from '@/data/regulations'
import { isActive, riskFactors, riskLevel } from '@/data/shipments'
import type { Product, Shipment } from '@/data/types'
import { FAMILY } from '@/data/products'
import { code, date, duty, num } from '@/lib/format'
import { DEMO_TODAY } from '@/lib/date'
import type { State } from '@/store/store'
import { activeDocs, DOC, missingDocs, openFindings, requiredDocs } from './documents'
import { missingQuestions } from './classify'
import { profileFor } from './profiles'

export interface Answer { text: string; list?: string[]; links?: { label: string; to: string }[]; flag?: 'info' | 'specialist' }
export interface AssistantContext { product?: Product; shipment?: Shipment; page: string; regulationId?: string; days: Day[] }

export const suggestions = (c: AssistantContext): string[] => [
  ...(c.product ? ['Varför har denna produkt fått denna varukod?', 'Vilken information behöver jag komplettera?'] : []),
  ...(c.shipment ? ['Varför är denna försändelse flaggad?', 'Vilka dokument saknas för den här försändelsen?'] : []),
  'Vilka av våra produkter påverkas av den senaste regeländringen?', 'Hur många fel har vi identifierat denna månad?', 'Visa alla produkter från Kina som behöver granskas.', 'Hur mycket tid har ClearPort sparat åt oss?', 'Förklara skillnaden mellan HS, KN och TARIC.',
].slice(0, 6)
const pl = (p: Product) => ({ label: `${p.sku} ${p.name}`, to: `/produkter?produkt=${p.id}` })
const sl = (s: Shipment) => ({ label: s.id, to: `/forsandelser/${s.id}` })

/** Lokal, regelstyrd assistent. Svaren byggs av aktuell data i appen. Saknas underlag säger den det. */
export function answer(q: string, c: AssistantContext, st: State): Answer {
  const t = q.toLowerCase()
  const idHit = t.match(/cp-?2026-?(\d{4})/)
  const ship = idHit ? st.shipment(`CP-2026-${idHit[1]}`) : c.shipment
  const sku = q.toUpperCase().match(/\b[A-Z]{2,4}\d{0,3}-\d{4,5}\b/)?.[0]
  const prod = sku && !idHit ? st.products.find((p) => p.sku === sku) : c.product

  if (/skillnad|\bhs\b.*\b(kn|taric)\b|vad (är|betyder) (hs|kn|taric)/.test(t)) return {
    text: 'De tre bygger på varandra. Varje steg lägger till två siffror.', list: ['HS, 6 siffror: världsgemensam struktur från Världstullorganisationen.', 'KN, 8 siffror: EU:s underindelning. Används vid export och i Intrastat.', 'TARIC, 10 siffror: EU:s kod vid import. Här finns bland annat tilläggstullar, kvoter och restriktioner.', 'Exempel: 9401 39 är HS, 9401 39 00 är KN och 9401 39 00 00 är TARIC.'],
    links: [{ label: 'Klassificera en produkt', to: '/klassificering' }],
  }
  if (/regeländring|nya regler|kn 2027|påverkas av/.test(t)) {
    const regs = st.regs.filter((r) => r.live)
    const reg = regs.find((r) => r.id === c.regulationId) ?? regs.filter((r) => !r.match.none).sort((a, b) => b.published.localeCompare(a.published))[0]
    const hit = st.products.filter((p) => affects(reg, p))
    return { text: `${reg.title} (${reg.simulated ? 'simulerat exempel' : 'verklig ändring'}) gäller från ${date(reg.effective)} och berör ${num(hit.length)} ${hit.length === 1 ? 'produkt' : 'produkter'} i registret.`, list: hit.slice(0, 4).map((p) => `${p.sku} ${p.name}`), links: [{ label: 'Öppna regeländringen', to: `/regelbevakning/${reg.id}` }], flag: hit.length ? 'specialist' : undefined }
  }
  if (/tid|timmar|spara/.test(t) && /spar|tid/.test(t)) {
    const m = c.days.filter((d) => d.date.slice(0, 7) === DEMO_TODAY.slice(0, 7)), y = c.days.reduce((a, d) => a + savedHours(d), 0)
    const live = savedHours(st.live)
    return { text: `Beräknad besparing är ${num(m.reduce((a, d) => a + savedHours(d), 0) + live)} timmar hittills i december och ${num(y + live)} timmar de senaste tolv månaderna.`, list: [`Antagande: ${TIME_MODEL.before} minuter per försändelse i dag och ${TIME_MODEL.after} minuter med ClearPort.`, 'Siffran är en simulering. Mät den verkliga tiden i en pilot innan den används i ett beslut.'], links: [{ label: 'Räkna i ROI-kalkylatorn', to: '/analys?flik=roi' }], flag: 'info' }
  }
  if (/hur många fel|antal fel|fel.*(månad|identifierat)/.test(t)) {
    const n = c.days.filter((d) => d.date.slice(0, 7) === DEMO_TODAY.slice(0, 7)).reduce((a, d) => a + d.errors, 0) + st.live.errors
    const open = st.shipments.filter(isActive).reduce((a, s) => a + openFindings(s).length, 0)
    return { text: `${num(n)} dokumentationsfel har identifierats hittills i december. ${num(open)} är öppna just nu.`, links: [{ label: 'Visa försändelser som kräver åtgärd', to: '/forsandelser?status=Kräver åtgärd' }, { label: 'Se felorsaker', to: '/analys?flik=diagnostisk' }] }
  }
  const land = Object.entries(COUNTRIES).find(([, v]) => t.includes(v.name.toLowerCase()))
  if (land && /produkt|artik|gransk/.test(t)) {
    const need = /gransk|avvik|fel/.test(t)
    const hit = st.products.filter((p) => p.origin === land[0] && (!need || p.status !== 'Verifierad'))
    return { text: `${num(hit.length)} produkter med ursprung i ${land[1].name}${need ? ' behöver granskas eller kompletteras' : ' finns i registret'}.`, list: hit.slice(0, 4).map((p) => `${p.sku} ${p.name}: ${p.status.toLowerCase()}`), links: [{ label: `Visa alla ${num(hit.length)}`, to: `/produkter?land=${land[0]}${need ? '&status=avvikelser' : ''}` }] }
  }
  if (/dokument.*sakna|sakna.*dokument|vilka dokument/.test(t)) {
    if (!ship) {
      const miss = st.shipments.filter((s) => isActive(s) && openFindings(s).some((f) => f.code === 'SAKNAT_DOKUMENT'))
      return { text: `${miss.length} försändelser saknar minst ett dokument. Öppna en försändelse för att se vilket.`, links: miss.slice(0, 5).map(sl) }
    }
    const miss = missingDocs(requiredDocs(ship), activeDocs(st.docsOf(ship.id)))
    return miss.length ? { text: `${ship.id} saknar ${miss.length} av ${requiredDocs(ship).length} dokument.`, list: miss.map((d) => DOC[d].sv), links: [{ label: 'Ladda upp dokument', to: `/dokument?forsandelse=${ship.id}` }] } : { text: `Alla dokument på listan finns för ${ship.id}.`, links: [{ label: 'Öppna dokumenten', to: `/dokument?forsandelse=${ship.id}` }] }
  }
  if (/flagg|risk|varför.*försändelse|vad är fel|stoppad/.test(t)) {
    if (!ship) { const bad = st.shipments.filter((s) => isActive(s) && riskLevel(s) === 'Hög'); return { text: `Jag behöver veta vilken försändelse du menar. ${bad.length} har hög risk just nu.`, links: bad.slice(0, 5).map(sl), flag: 'info' } }
    const open = openFindings(ship)
    if (!open.length) return { text: `${ship.id} har inga öppna avvikelser. Risknivån är ${riskLevel(ship).toLowerCase()}.`, list: [...(ship.recheck ? [`Ny kontroll krävs: ${ship.recheck}.`] : []), ...(!ship.reviewed ? ['Dokumenten har ännu inte granskats.'] : []), ...riskFactors(ship).map((f) => `${f.label}: ${f.points} poäng`)], links: [sl(ship)] }
    return { text: `${ship.id} har ${open.length} öppna avvikelser, varav ${open.filter((f) => f.severity === 'Kritiskt fel').length} kritiska.`, list: open.map((f) => `${f.title}. ${f.recommendation}`), links: [{ label: 'Öppna granskningen', to: `/dokument?forsandelse=${ship.id}` }], flag: open.some((f) => f.code === 'KLASSIFICERING') ? 'specialist' : undefined }
  }
  if (/komplettera|vilken information|vad saknas|saknar information/.test(t)) {
    if (c.page === 'klassificering' && st.classify.profileId && st.classify.phase !== 'result') { const m = missingQuestions(profileFor(st.classify.profileId), st.classify.answers); return m.length ? { text: `${m.length} uppgifter saknas för ${st.classify.name}.`, list: m.map((x) => `${x.text} ${x.why}`), flag: 'info' } : { text: 'Alla frågor är besvarade. Du kan köra analysen.' } }
    if (prod) { const m = [!prod.material && 'Material', !prod.origin && 'Ursprungsland', !prod.code && 'Varukod'].filter(Boolean) as string[]; return m.length ? { text: `${prod.sku} saknar ${m.length} ${m.length === 1 ? 'uppgift' : 'uppgifter'}.`, list: m, links: [pl(prod)], flag: 'info' } : { text: `${prod.sku} har alla grunduppgifter. Status: ${prod.status.toLowerCase()}. ${prod.reason}.`, links: [pl(prod)] } }
    if (ship) return answer('vilka dokument saknas', { ...c, shipment: ship }, st)
    return { text: `${st.counts.noMaterial} produkter saknar material och ${st.counts.missing} saknar varukod. Material behövs först, eftersom det styr koden.`, links: [{ label: 'Visa produkter som väntar på komplettering', to: '/produkter?status=Väntar på komplettering' }], flag: 'info' }
  }
  if (/varför|varukod|klassific|tullsats|vilken kod/.test(t)) {
    if (c.page === 'klassificering' && st.classify.result) { const r = st.classify.result; return { text: r.code ? `Förslaget är ${code(r.taric ?? r.code)} med ${r.confidence} % säkerhet i demoläget.` : 'Underlaget räcker inte för att föreslå en kod.', list: r.reasons, flag: r.needsHuman ? 'specialist' : undefined } }
    if (prod) {
      const tl = tariff(prod.code ?? prod.suggested), fam = FAMILY.get(prod.family)
      if (!prod.code) return { text: `${prod.sku} har ingen registrerad kod.${prod.suggested ? ` Det finns ett förslag: ${code(prod.suggested)}.` : ''}`, list: prod.material ? undefined : ['Material saknas och behövs för ett förslag.'], links: [pl(prod)], flag: 'info' }
      return { text: `${prod.sku} är registrerad på ${code(prod.code)}: ${tl?.text ?? 'text saknas i demoutdraget'}.`, list: [`Material: ${prod.material ?? 'saknas'}. Användning: ${prod.usage.toLowerCase()}.`, `Tullsats: ${duty(prod.duty)} (${tl?.rate.status === 'official' ? 'från TARIC' : 'ej verifierad'}).`, `${prod.reason}.`, ...(prod.suggested && kn8(prod.suggested) !== kn8(prod.code) ? [`Föreslagen kod är ${code(prod.suggested)}, eftersom varugruppen ${fam?.name.toLowerCase()} normalt hör dit.`] : [])], links: [pl(prod)], flag: prod.status === 'Verifierad' ? undefined : 'specialist' }
    }
    return { text: 'Jag behöver veta vilken produkt du menar. Öppna produkten eller skriv artikelnumret, till exempel KS-4120.', links: [{ label: 'Öppna produktregistret', to: '/produkter' }], flag: 'info' }
  }
  if (/hjälp|vad kan du/.test(t)) return { text: 'Jag kan svara på frågor om produkter, försändelser, dokument, regeländringar och nyckeltal i appen.', list: suggestions(c) }
  if (prod && sku) return { text: `${prod.sku} ${prod.name}. Status: ${prod.status.toLowerCase()}. Ursprung: ${country(prod.origin)}.`, links: [pl(prod)] }
  if (ship && idHit) return { text: `${ship.id} från ${ship.fromPlace} till ${ship.toPlace}. Status: ${ship.status.toLowerCase()}.`, links: [sl(ship)] }
  return { text: 'Den frågan kan jag inte besvara i demoläget. Ingen språkmodell är ansluten, så jag svarar bara på frågor som bygger på data i appen.', list: ['Prova att fråga om en varukod, en försändelse, en regeländring eller sparad tid.'], flag: 'info' }
}
