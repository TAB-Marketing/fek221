import { kn8 } from './nomenclature'
import type { Product, RegCategory, Regulation } from './types'

export const REG_CATEGORIES: RegCategory[] = ['Ändrade varukoder', 'Förändrade tullsatser', 'Importrestriktioner', 'Exportrestriktioner', 'Sanktioner', 'Antidumpningstullar', 'Förändrade dokumentationskrav', 'Handelsavtal', 'Ursprungskrav']
export const SCENARIO_REG = 'REG-131'
const SIM = 'Simulerat exempel, ClearPort demodata'

/**
 * Poster med `simulated: true` är påhittade för demon. Två poster beskriver verkliga ändringar och länkar till källan.
 */
export const REGULATIONS: Regulation[] = [
  {
    id: SCENARIO_REG, title: 'Ny underindelning för bärbara LED-arbetslampor', category: 'Ändrade varukoder', published: '2026-12-22', effective: '2027-01-15', countries: ['CN'], codes: ['94054239'],
    summary: 'I scenariot får bärbara LED-arbetslampor med metallhölje ett eget TARIC-nummer och en ny tullsats. Produkter som ligger kvar på det gamla numret behöver klassificeras om före ikraftträdandet.',
    action: 'Granska berörda LED-arbetslampor och uppdatera varukoden före 15 januari 2027.', source: SIM, simulated: true, match: { families: ['led-arbetslampa'], origins: ['CN'] }, dutyDelta: 1.0, newDuty: 3.7,
    remap: { from: '94054239', to: '9405423995' }, status: 'Ny', live: false,
  },
  {
    id: 'REG-130', title: 'KN 2027 har publicerats', category: 'Ändrade varukoder', published: '2026-10-30', effective: '2027-01-01', countries: ['EU'], codes: [],
    summary: 'Kommissionens genomförandeförordning (EU) 2026/2163 innehåller Kombinerade nomenklaturen för 2027. Demon har inte jämfört registret mot den nya versionen, så antalet berörda produkter är okänt.',
    action: 'Stäm av hela registret mot KN 2027 före årsskiftet.', source: 'Europeiska kommissionen, Skatter och tullar', url: 'https://taxation-customs.ec.europa.eu/news/commission-publishes-2027-version-combined-nomenclature-2026-10-30_en', simulated: false, match: { none: true }, status: 'Ny', live: true,
  },
  {
    id: 'REG-118', title: 'Nummer 9401 30 ersatt av 9401 31 och 9401 39', category: 'Ändrade varukoder', published: '2021-10-29', effective: '2022-01-01', countries: ['EU'], codes: ['94013000'],
    summary: 'När HS 2022 infördes delades numret för svängbara stolar med höj- och sänkbar sits upp efter material. Registret innehåller fortfarande produkter med det upphörda numret.',
    action: 'Ersätt varukoden på de produkter som ligger kvar på 9401 30 00.', source: 'Genomförandeförordning (EU) 2021/1832', url: 'https://eur-lex.europa.eu/eli/reg_impl/2021/1832/oj', simulated: false, match: { codes: ['94013000'] }, remap: { from: '94013000', to: '94013900' }, status: 'Pågår', live: true, assigneeId: 'U2',
  },
  {
    id: 'REG-127', title: 'Höjd tullsats för skor med läderöverdel', category: 'Förändrade tullsatser', published: '2026-12-10', effective: '2027-02-01', countries: ['IN'], codes: ['64039996'], summary: 'I exemplet höjs tullsatsen med 1,5 procentenheter för varor med ursprung i Indien.',
    action: 'Räkna om inköpskalkylen för vårens leveranser.', source: SIM, simulated: true, match: { codes: ['64039996'], origins: ['IN'] }, dutyDelta: 1.5, status: 'Ny', live: true,
  },
  {
    id: 'REG-126', title: 'Utökad provning av kontaktmaterial för livsmedel', category: 'Importrestriktioner', published: '2026-12-04', effective: '2027-03-01', countries: ['CN'], codes: ['96170000', '73239300'], summary: 'I exemplet krävs provningsrapport vid import av dryckeskärl i rostfritt stål.',
    action: 'Begär provningsrapport från leverantören för varje artikel.', source: SIM, simulated: true, match: { codes: ['96170000', '73239300'], origins: ['CN'] }, status: 'Ny', live: true,
  },
  {
    id: 'REG-124', title: 'Exportkontroll för viss datorutrustning', category: 'Exportrestriktioner', published: '2026-11-26', effective: '2027-01-10', countries: ['CH', 'GB', 'US'], codes: ['84713000'], summary: 'I exemplet krävs en skriftlig slutanvändarförsäkran vid export av bärbara datorer.',
    action: 'Lägg till slutanvändarförsäkran i dokumentlistan för export.', source: SIM, simulated: true, match: { codes: ['84713000'] }, status: 'Ny', live: true,
  },
  {
    id: 'REG-122', title: 'Uppdaterad lista över spärrade motparter', category: 'Sanktioner', published: '2026-11-19', effective: '2026-11-20', countries: ['Alla'], codes: [], summary: 'I exemplet har en screening av leverantörer och kunder körts om mot en ny lista. Ingen av Nordic Trades motparter fanns med.',
    action: 'Ingen åtgärd krävs. Spara utfallet som underlag.', source: SIM, simulated: true, match: { none: true }, status: 'Hanterad', live: true,
  },
  {
    id: 'REG-120', title: 'Tilläggstull på trappstegar av aluminium', category: 'Antidumpningstullar', published: '2026-11-12', effective: '2027-01-20', countries: ['CN'], codes: ['76169990'], summary: 'I exemplet införs en preliminär tilläggstull på 11,2 procent för trappstegar av aluminium från Kina.',
    action: 'Jämför med alternativa leverantörer och kontrollera ursprungsintyg.', source: SIM, simulated: true, match: { families: ['stege'], origins: ['CN'] }, dutyDelta: 11.2, status: 'Pågår', live: true, assigneeId: 'U4',
  },
  {
    id: 'REG-116', title: 'Krav på utförligare varubeskrivning', category: 'Förändrade dokumentationskrav', published: '2026-10-22', effective: '2026-12-01', countries: ['EU'], codes: ['94013900', '94017100'], summary: 'I exemplet måste fakturan ange material och funktion för sitsmöbler.',
    action: 'Uppdatera leverantörsinstruktionen för kontorsmöbler.', source: SIM, simulated: true, match: { codes: ['94013900', '94017100'] }, status: 'Pågår', live: true, assigneeId: 'U3',
  },
  {
    id: 'REG-113', title: 'Ändrad avtrappning i frihandelsavtal', category: 'Handelsavtal', published: '2026-10-08', effective: '2027-01-01', countries: ['VN'], codes: ['62052000', '62113310'], summary: 'I exemplet sänks förmånstullen för kläder med 2 procentenheter, förutsatt giltigt ursprungsintyg.',
    action: 'Begär ursprungsintyg för att kunna använda förmånen.', source: SIM, simulated: true, match: { codes: ['62052000', '62113310'], origins: ['VN'] }, dutyDelta: -2, status: 'Ny', live: true,
  },
  {
    id: 'REG-109', title: 'Skärpt bearbetningskrav för trikåvaror', category: 'Ursprungskrav', published: '2026-09-24', effective: '2027-01-01', countries: ['TR', 'BD'], codes: ['61102091', '61091000'], summary: 'I exemplet måste både stickning och sömnad ske i ursprungslandet för att varan ska få förmånsursprung.',
    action: 'Inhämta tillverkardeklaration från berörda leverantörer.', source: SIM, simulated: true, match: { codes: ['61102091', '61091000'], origins: ['TR', 'BD'] }, status: 'Ny', live: true,
  },
]
export function affects(reg: Regulation, p: Product): boolean {
  const m = reg.match
  if (m.none) return false
  if (p.regulationId === reg.id) return true
  if (m.families && !m.families.includes(p.family)) return false
  if (m.codes && !m.codes.includes(kn8(p.code))) return false
  if (m.origins && !(p.origin && m.origins.includes(p.origin))) return false
  return true
}
