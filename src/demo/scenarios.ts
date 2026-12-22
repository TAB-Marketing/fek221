import { DEMO_SHIPMENT } from '@/engine/documents'
import { reveal } from '@/lib/scroll'
import { PROFILES } from '@/engine/classify'
import { SCENARIO_REG } from '@/data/regulations'
import { ROI_DEFAULT, type RoiInput } from '@/engine/roi'
import { useStore } from '@/store/store'

/** `run` körs en gång. `show` ställer bara in vyn och används när presentatören bläddrar tillbaka till ett steg som redan är kört. */
export interface Step { title: string; say: string; route?: string; run?: () => void | Promise<void>; show?: () => void }
export interface Scenario { id: number; title: string; text: string; seconds: number; steps: Step[] }
const s = () => useStore.getState()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const chair = PROFILES[0]
const erpIssues = () => s().products.filter((p) => p.source === 'Dynamics 365' && p.status !== 'Verifierad')

/** Varje steg kör samma funktioner som knapparna i gränssnittet. Det går därför bra att klicka själv i stället för att trycka Nästa. */
export const SCENARIOS: Scenario[] = [
  {
    id: 1, title: 'AI-klassificering', text: 'Från bild till godkänd varukod i affärssystemet.', seconds: 45,
    steps: [
      { title: 'Välj bilden på kontorsstolen', say: 'I dag slår någon upp koden för hand. Här räcker en bild för att komma i gång.', route: '/klassificering', run: () => { s().resetClassify('image'); s().chooseProfile(chair.id, { image: chair.image, sourceName: 'kontorsstol.jpg', name: chair.name, method: 'image' }) } },
      { title: 'Besvara följdfrågorna', say: 'Systemet frågar bara om det som bilden inte kan visa. Svaren styr koden.', run: async () => { for (const [k, v] of Object.entries(chair.preset)) { s().setClassify({ answers: { ...s().classify.answers, [k]: v } }); await wait(260) } } },
      { title: 'Kör analysen', say: 'Förslaget kommer med motivering, alternativ och vad som måste kontrolleras.', run: () => s().runClassify() },
      { title: 'Godkänn internt', say: 'En människa fattar beslutet. Registret och historiken uppdateras direkt.', run: () => s().approveClassification() },
      { title: 'Synkronisera med ERP', say: 'Den godkända koden skickas till affärssystemet. I demon är steget simulerat.', run: () => s().syncClassification() },
    ],
  },
  {
    id: 2, title: 'Dokumentationsfel', text: 'Fem avvikelser hittas och hanteras innan godset lämnar hamnen.', seconds: 60,
    steps: [
      { title: 'Läs in fyra dokument', say: '500 kontorsstolar från Shanghai. Fyra dokument, skrivna av olika personer.', route: `/dokument?forsandelse=${DEMO_SHIPMENT}`, run: () => s().loadDemoDocs() },
      { title: 'Granska dokumenten', say: 'Dokumenten jämförs med varandra, med registret och med reglerna.', run: () => s().runReview() },
      { title: 'Öppna ett fel', say: 'Packlistan säger 6 450 kg, fakturan 6 200. Styckvikten i registret visar vilken som troligen är fel.', run: () => s().setReview({ selected: 'NETTOVIKT' }) },
      { title: 'Läs in korrigerad version', say: 'Leverantören skickar rättade dokument. Originalen sparas oförändrade.', run: () => { s().setReview({ selected: null }); s().loadCorrected() } },
      { title: 'Granska igen', say: 'Samma kontroller körs om från början.', run: () => s().runReview() },
      { title: 'Visa försändelsen', say: 'Försändelsen är klar för intern granskning. Det är inte samma sak som ett myndighetsbeslut.', route: `/forsandelser/${DEMO_SHIPMENT}` },
    ],
  },
  {
    id: 3, title: 'Automatisk ERP-granskning', text: '250 produkter importeras och kontrolleras på några sekunder.', seconds: 40,
    steps: [
      { title: 'Importera från Dynamics 365', say: '250 nya artiklar hämtas från affärssystemet. Anslutningen är simulerad.', route: '/produkter?kalla=Dynamics 365', run: async () => { await s().importErp() } },
      { title: 'Analysera produkterna', say: 'Varje post kontrolleras: finns koden, är den giltig och stämmer den med materialet?', route: '/produkter?kalla=Dynamics 365', run: () => s().scan('erp') },
      { title: 'Visa avvikelserna', say: '29 av 250 behöver en människa. De andra 221 klarade kontrollen.', route: '/produkter?kalla=Dynamics 365&status=avvikelser', run: () => s().closeScan() },
      { title: 'Skapa förslag', say: 'Systemet föreslår koder där underlaget räcker. Resten blir en uppgift om komplettering.', run: () => { const n = s().suggestProducts(erpIssues().filter((p) => p.material).map((p) => p.id)); s().toast(`${n} förslag väntar på granskning.`) } },
    ],
  },
  {
    id: 4, title: 'Regeländring', text: 'En simulerad ändring i tulltaxan berör tolv produkter.', seconds: 40,
    steps: [
      { title: 'En regeländring publiceras', say: 'Ändringen är påhittad för demon, men det är så här en verklig ändring skulle tas emot.', route: '/regelbevakning', run: () => s().publishRegulation() },
      { title: 'Visa berörda produkter', say: 'Tolv produkter är redan flaggade, och de försändelser som innehåller dem.', route: `/regelbevakning/${SCENARIO_REG}` },
      { title: 'Godkänn omklassificeringen', say: 'Den ansvarige granskar och godkänner. Varje ändring loggas med före och efter.', run: () => s().approveRegulation(SCENARIO_REG, s().products.filter((p) => p.regulationId === SCENARIO_REG).map((p) => p.id)) },
      { title: 'Synkronisera till ERP', say: 'Affärssystemet får de nya koderna innan ändringen börjar gälla.', run: () => { s().syncProducts(s().products.filter((p) => p.code === '9405423995' && !p.erpSynced).map((p) => p.id)) } },
    ],
  },
  {
    id: 5, title: 'Ekonomisk nytta', text: 'Räkna på besparingen med företagets egna siffror.', seconds: 45,
    steps: [
      { title: 'Öppna ROI-kalkylatorn', say: '200 försändelser per månad. Kontrollen går från 15 till 5 minuter, värderat till 400 kr per timme.', route: '/analys?flik=roi', run: () => s().setRoi(ROI_DEFAULT) },
      { title: 'Öka volymen', say: 'Vad händer om volymen växer till 220 försändelser i månaden?', run: () => glide('shipments', 220) },
      { title: 'Pröva ett försiktigt fall', say: 'Vad händer om kontrollen tar 10 minuter i stället för 5? Jämför tidsvärdet med licensen.', run: () => glide('minutesAfter', 10) },
      { title: 'Tillbaka till grundfallet', say: 'Kalkylen bygger på illustrativa antaganden. De behöver prövas i en pilot.', run: async () => { await Promise.all([glide('shipments', ROI_DEFAULT.shipments), glide('minutesAfter', ROI_DEFAULT.minutesAfter)]) } },
    ],
  },
]
const QUICK_PRODUCT = 'P00001'
/** Väntar tills vyn har ritats om, rullar dit och rättar läget en gång till när innehållet har växt klart. */
const into = (testid: string, block: 'start' | 'center' = 'start', onlyIfHidden = false) => { if (typeof document === 'undefined') return; const go = () => reveal(document.querySelector(`[data-testid="${testid}"]`), block, 'auto', onlyIfHidden); setTimeout(go, 120); setTimeout(go, 420) }
/** Börjar överst och rullar bara om målet inte får plats, vilket händer på smala skärmar. */
const top = (testid: string) => { if (typeof document === 'undefined') return; document.getElementById('innehall')?.scrollTo({ top: 0 }); into(testid, 'start', true) }
const phase = (p: 'questions' | 'result') => () => { if (s().classify.profileId) s().setClassify({ phase: s().classify.result || p === 'questions' ? p : 'questions' }) }
/**
 * Ett sammanhängande kundfall på ungefär 90 sekunder. Samma artikel följer med hela vägen:
 * den saknar varukod, klassificeras, synkas till affärssystemet och finns sedan i försändelsens dokument.
 */
export const QUICK: Scenario = {
  id: 0, title: 'Snabbpresentation', text: 'Från saknad varukod till granskade dokument och ekonomisk nytta, i ett kundfall.', seconds: 90,
  steps: [
    { title: 'Kunden importerar kontorsstolar', say: 'Nordic Trade AB i Göteborg tar hem 500 kontorsstolar från Shanghai. Företaget och försändelsen är påhittade.', route: `/forsandelser/${DEMO_SHIPMENT}` },
    { title: 'Stolen saknar varukod', say: 'Artikeln KS-4120 finns i affärssystemet men saknar varukod. Utan kod kan importen inte deklareras.', route: '/produkter?status=Saknar varukod' },
    { title: 'Produktbilden analyseras', say: 'Användaren utgår från en bild av stolen. Exempelbildens egenskaper är inlagda i förväg.', route: '/klassificering', show: phase('questions'),
      run: () => { const p = s().product(QUICK_PRODUCT)!, o = p.origin ?? 'CN'; s().resetClassify('image'); s().chooseProfile(chair.id, { method: 'image', productId: p.id, name: p.name, image: chair.image, sourceName: `${p.sku}.jpg`, sourceText: '', ctx: { direction: 'Import', origin: o, from: o, to: 'SE', category: p.category, material: p.material ?? '', usage: p.usage } }) } },
    { title: 'ClearPort ställer följdfrågor', say: 'Frågorna gäller det som en bild inte kan visa. Svaren avgör vilken kod som föreslås.', route: '/klassificering', show: phase('questions'), run: async () => { for (const [k, v] of Object.entries(chair.preset)) { if (s().classify.answers[k]) continue; s().setClassify({ answers: { ...s().classify.answers, [k]: v } }); await wait(240) } } },
    { title: 'En varukod föreslås med motivering', say: 'Förslaget visar vägen genom tulltaxan, bortvalda alternativ och det som fortfarande saknas. Analysen är simulerad.', route: '/klassificering', show: phase('result'), run: async () => { await s().runClassify(); into('forklaring') } },
    { title: 'Förslaget godkänns internt', say: 'En människa fattar beslutet. Vyn visar vad som ändras i affärssystemet.', route: '/klassificering', show: phase('result'), run: () => s().approveClassification() },
    { title: 'Affärssystemet uppdateras', say: 'Den godkända koden skrivs tillbaka till Dynamics 365. Anslutningen är simulerad och fungerar utan internet.', route: '/klassificering', show: () => { phase('result')(); into('erp-steg', 'center', true) }, run: async () => { into('erp-steg', 'center', true); await s().syncClassification(); into('erp-steg', 'center', true) } },
    { title: 'Transportdokumenten granskas', say: 'Faktura, packlista, konossement och produktblad jämförs med varandra och med produktregistret.', route: `/dokument?forsandelse=${DEMO_SHIPMENT}`, show: () => top('sammanfattning'), run: async () => { s().loadDemoDocs(); await wait(900); await s().runReview(); top('sammanfattning') } },
    { title: 'Fem avvikelser identifieras', say: 'Packlistan anger 6 450 kg. Fakturan och produktregistret anger 6 200 kg. Uppgiften markeras i alla berörda dokument.', route: `/dokument?forsandelse=${DEMO_SHIPMENT}`, show: () => { if (s().findingsOf(DEMO_SHIPMENT).some((f) => f.id === 'NETTOVIKT')) { s().setReview({ selected: 'NETTOVIKT' }); into('jamforelse', 'center') } }, run: () => { s().setReview({ selected: 'NETTOVIKT' }); into('jamforelse', 'center') } },
    { title: 'Avvikelserna hanteras', say: 'Leverantören skickar rättade dokument. Originalen sparas och samma kontroller körs om från början.', route: `/dokument?forsandelse=${DEMO_SHIPMENT}`, show: () => top('sammanfattning'), run: async () => { top('sammanfattning'); s().setReview({ selected: null }); s().loadCorrected(); await wait(700); await s().runReview(true); top('sammanfattning') } },
    { title: 'Noll kvarvarande avvikelser', say: 'Resultatet visar värdena före och efter. Försändelsen är klar för intern granskning. Ingen myndighet har godkänt något.', route: `/dokument?forsandelse=${DEMO_SHIPMENT}`, show: () => { into('resultat') }, run: () => { s().setReview({ selected: null }); into('resultat') } },
    { title: 'Den ekonomiska nyttan', say: '200 försändelser i månaden och 10 minuter sparade per kontroll ger 10 338 kr per månad efter licens. Antagandena är illustrativa.', route: '/analys?flik=roi', show: () => into('roi-netto', 'center', true), run: () => { s().setRoi(ROI_DEFAULT); into('roi-netto', 'center', true) } },
  ],
}
export const ALL_SCENARIOS: Scenario[] = [QUICK, ...SCENARIOS]
async function glide(key: keyof RoiInput, to: number) {
  const from = s().roi[key]
  for (let i = 1; i <= 16; i++) { s().setRoi({ [key]: i === 16 ? to : Math.round(from + ((to - from) * i) / 16) }); await wait(45) }
}
