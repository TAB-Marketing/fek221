import { DEMO_SHIPMENT } from '@/engine/documents'
import { PROFILES } from '@/engine/classify'
import { SCENARIO_REG } from '@/data/regulations'
import { ROI_DEFAULT, type RoiInput } from '@/engine/roi'
import { useStore } from '@/store/store'

export interface Step { title: string; say: string; route?: string; run?: () => void | Promise<void> }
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
      { title: 'Visa försändelsen', say: 'Försändelsen är klar för internt godkännande. Det är inte samma sak som ett myndighetsbeslut.', route: `/forsandelser/${DEMO_SHIPMENT}` },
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
      { title: 'Öppna ROI-kalkylatorn', say: '200 försändelser per månad. Tio minuter frigörs per kontroll, värderade till 400 kr per timme.', route: '/analys?flik=roi', run: () => s().setRoi(ROI_DEFAULT) },
      { title: 'Öka volymen', say: 'Vad händer om volymen växer till 220 försändelser i månaden?', run: () => glide('shipments', 220) },
      { title: 'Pröva ett försiktigt fall', say: 'Vad händer om kontrolltiden bara minskar med 25 %? Jämför tidsvärdet med licensen.', run: async () => { await Promise.all([glide('timeSaving', 25), glide('errorReduction', 25)]) } },
      { title: 'Tillbaka till grundfallet', say: 'Kalkylen är ett underlag för diskussion. Antagandena behöver prövas i en pilot.', run: async () => { await Promise.all([glide('shipments', ROI_DEFAULT.shipments), glide('timeSaving', ROI_DEFAULT.timeSaving), glide('errorReduction', ROI_DEFAULT.errorReduction)]) } },
    ],
  },
]
async function glide(key: keyof RoiInput, to: number) {
  const from = s().roi[key]
  for (let i = 1; i <= 16; i++) { s().setRoi({ [key]: i === 16 ? to : Math.round(from + ((to - from) * i) / 16) }); await wait(45) }
}
