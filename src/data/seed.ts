import { addDays, DEMO_TODAY } from '@/lib/date'
import { RULE_VERSION } from './nomenclature'
import { DEFAULT_ROLES, USERS } from './parties'
import { REG_CATEGORIES } from './regulations'
import type { AuditEntry, Comment, Notification, NotificationKind, Permission, RegCategory, Role, Task, User } from './types'

const at = (daysAgo: number, t: string) => `${addDays(DEMO_TODAY, -daysAgo)}T${t}:00`
export const seedTasks = (): Task[] => [
  { id: 'T1', title: 'Begär komplett dokumentuppsättning för CP-2026-0847', description: 'Leverantören har aviserat att handlingarna skickas i dag.', assigneeId: 'U3', priority: 'Hög', due: '2026-12-22', status: 'Pågår', ref: { kind: 'shipment', id: 'CP-2026-0847' }, createdAt: at(2, '09:12') },
  { id: 'T2', title: 'Ersätt 9401 30 00 på 12 kontorsstolar', description: 'Numret upphörde 2022. Förslag finns i registret.', assigneeId: 'U2', priority: 'Hög', due: '2026-12-23', status: 'Öppen', ref: { kind: 'regulation', id: 'REG-118' }, createdAt: at(4, '14:30') },
  { id: 'T3', title: 'Komplettera material på åtta produkter', description: 'Material krävs för att kunna föreslå varukod.', assigneeId: 'U5', priority: 'Normal', due: '2026-12-29', status: 'Öppen', createdAt: at(5, '10:05'), auto: true },
  { id: 'T4', title: 'Räkna på tilläggstull för aluminiumstegar', description: 'Jämför landad kostnad före och efter 20 januari.', assigneeId: 'U4', priority: 'Normal', due: '2027-01-08', status: 'Pågår', ref: { kind: 'regulation', id: 'REG-120' }, createdAt: at(8, '11:20') },
  { id: 'T5', title: 'Stäm av vikt och ursprung i CP-2026-0812', description: 'Packlistan avviker från övriga dokument.', assigneeId: 'U3', priority: 'Hög', due: '2026-12-22', status: 'Öppen', ref: { kind: 'shipment', id: 'CP-2026-0812' }, createdAt: at(1, '15:41') },
  { id: 'T6', title: 'Uppdatera leverantörsinstruktion för kontorsmöbler', description: 'Lägg till krav på material och funktion i varubeskrivningen.', assigneeId: 'U1', priority: 'Låg', due: '2027-01-15', status: 'Öppen', ref: { kind: 'regulation', id: 'REG-116' }, createdAt: at(12, '08:55') },
  { id: 'T7', title: 'Verifiera kod för porslinsmugg inför kampanj', description: 'Klart. Koden bekräftad.', assigneeId: 'U2', priority: 'Normal', due: '2026-12-18', status: 'Löst', createdAt: at(9, '13:00') },
]
export const seedNotifications = (): Notification[] => [
  { id: 'N1', kind: 'Dokument', title: 'Kritiska fel i CP-2026-0812', body: 'Nettovikt och ursprung skiljer sig mellan dokumenten.', at: at(0, '08:14'), read: false, to: '/forsandelser/CP-2026-0812' },
  { id: 'N2', kind: 'Uppgifter', title: 'En uppgift förfaller i dag', body: 'Begär komplett dokumentuppsättning för CP-2026-0847.', at: at(0, '07:30'), read: false, to: '/uppgifter' },
  { id: 'N3', kind: 'Produkter', title: '12 produkter har upphörd varukod', body: 'Förslag på ersättning finns i registret.', at: at(1, '16:02'), read: true, to: '/produkter?status=Inaktuell varukod' },
  { id: 'N4', kind: 'Regeländringar', title: 'KN 2027 har publicerats', body: 'Stäm av registret före årsskiftet.', at: at(3, '09:00'), read: true, to: '/regelbevakning/REG-130' },
]
let n = 0
const a = (d: number, t: string, user: string, area: AuditEntry['area'], action: string, object: string, x: Partial<AuditEntry> = {}): AuditEntry => ({ id: `A${++n}`, at: at(d, t), user, area, action, object, ruleVersion: RULE_VERSION, ...x })
export const seedAudit = (): AuditEntry[] => {
  n = 0
  return [
    a(0, '08:14', 'Automatisk kontroll', 'Dokument', 'Dokumentkontroll genomförd', 'CP-2026-0812', { link: '/forsandelser/CP-2026-0812', after: '3 avvikelser', docs: ['Handelsfaktura', 'Packlista', 'Konossement'] }),
    a(1, '15:41', 'Johan Åkesson', 'Uppgift', 'Uppgift skapad', 'Stäm av vikt och ursprung i CP-2026-0812', { link: '/uppgifter' }),
    a(1, '13:22', 'Elin Sandberg', 'Klassificering', 'Klassificering godkänd internt', 'KS-4120 Kontorsstol Ergo 300', { link: '/produkter?produkt=P00001', before: '9401 71 00', after: '9401 39 00', ai: '9401 39 00 (94 %)', decision: 'Godkänd av människa' }),
    a(1, '10:03', 'Johan Åkesson', 'Försändelse', 'Status ändrad', 'CP-2026-0854', { link: '/forsandelser/CP-2026-0854', before: 'Klar för intern granskning', after: 'Godkänd internt', decision: 'Godkänd av människa' }),
    a(2, '16:48', 'Elin Sandberg', 'Klassificering', 'AI-förslag ändrat', 'Datorryggsäck Origo 300', { before: '4202 92 98', after: '4202 92 91', ai: '4202 92 98 (61 %)', decision: 'Ändrad av människa' }),
    a(2, '09:12', 'Alexander Hvittfeldt', 'Uppgift', 'Uppgift skapad', 'Begär komplett dokumentuppsättning för CP-2026-0847', { link: '/uppgifter' }),
    a(4, '14:30', 'Automatisk kontroll', 'Regelbevakning', 'Produkter flaggade', 'REG-118', { link: '/regelbevakning/REG-118', after: '12 produkter' }),
    a(6, '11:15', 'Mira Lindqvist', 'Inställning', 'Visningsvaluta ändrad', 'Språk och valuta', { before: 'EUR', after: 'SEK' }),
    a(8, '09:40', 'Oskar Nyman', 'Integration', 'Testsynkronisering genomförd', 'Fortnox', { link: '/integrationer', after: '40 poster lästa' }),
  ]
}
export const seedComments = (): Comment[] => [
  { id: 'C1', ref: 'CP-2026-0847', user: 'Johan Åkesson', at: at(2, '09:20'), text: 'Li Wen skickar faktura, packlista, konossement och produktblad i dag. Kör kontrollen direkt när de kommer.' },
  { id: 'C2', ref: 'P00001', user: 'Elin Sandberg', at: at(1, '13:24'), text: 'Stolen är svängbar och ställbar i höjd enligt produktbladet. Koden är kontrollerad mot KN 2026.' },
]

export interface Rules { humanReview: boolean; missingInfoTask: boolean; criticalBlocks: boolean; regAutoCheck: boolean; erpSync: boolean }
export interface Settings {
  company: { name: string; orgNr: string; eori: string; vat: string; address: string; contact: string }
  notifications: Record<NotificationKind, boolean>
  rules: Rules
  ai: { threshold: number; askQuestions: boolean; showAlternatives: boolean }
  currency: 'SEK' | 'EUR' | 'USD'
  docLanguage: 'Engelska' | 'Svenska'
  roles: Record<Role, Permission[]>
  users: User[]
  subscriptions: RegCategory[]
  sources: Record<string, boolean>
  plan: 'Bas' | 'Tillväxt' | 'Företag'
}
export const seedSettings = (): Settings => ({
  company: { name: 'Nordic Trade AB', orgNr: '559999-0000 (fiktivt)', eori: 'SE5599990000 (fiktivt)', vat: 'SE559999000001 (fiktivt)', address: 'Demogatan 1, 411 00 Göteborg', contact: 'tull@nordictrade.example' },
  notifications: { Dokument: true, Produkter: true, Regeländringar: true, Integrationer: true, Uppgifter: true },
  rules: { humanReview: true, missingInfoTask: true, criticalBlocks: true, regAutoCheck: true, erpSync: true },
  ai: { threshold: 80, askQuestions: true, showAlternatives: true }, currency: 'SEK', docLanguage: 'Engelska', roles: structuredClone(DEFAULT_ROLES), users: structuredClone(USERS),
  subscriptions: [...REG_CATEGORIES], sources: { kn: true, taric: true, a2m: false, sanktioner: true }, plan: 'Tillväxt',
})

export interface Integration { id: string; name: string; group: string; text: string; state: 'Simulerat ansluten' | 'Tillgänglig i demo' | 'Kräver konfigurering'; types: string[]; history: { at: string; text: string; count: number; ok: boolean }[]; mapping?: Record<string, string>; selected?: string[] }
const i = (id: string, name: string, group: string, text: string, types: string[], state: Integration['state'] = 'Tillgänglig i demo', history: Integration['history'] = []): Integration => ({ id, name, group, text, types, state, history })
export const INTEGRATION_GROUPS = ['ERP och affärssystem', 'CRM', 'E-handel', 'Tull och regeldata', 'Transport och logistik']
export const seedIntegrations = (): Integration[] => {
  const [E, C, H, T, L] = INTEGRATION_GROUPS
  const erp = ['Produkter', 'Leverantörer', 'Inköpsorder', 'Varukoder']
  return [
    i('d365', 'Microsoft Dynamics 365', E, 'Hämta artiklar och inköpsorder och skriv tillbaka godkända varukoder.', erp), i('sap', 'SAP', E, 'Artikelregister, materialdata och inköpsorder från S/4HANA.', erp), i('visma', 'Visma', E, 'Artiklar, leverantörer och order.', erp),
    i('fortnox', 'Fortnox', E, 'Artikelregister och leverantörsfakturor.', ['Produkter', 'Leverantörer', 'Leverantörsfakturor'], 'Simulerat ansluten', [{ at: at(8, '09:40'), text: 'Testsynkronisering av artiklar', count: 40, ok: true }]), i('odoo', 'Odoo', E, 'Artiklar, lager och inköp.', erp),
    i('salesforce', 'Salesforce', C, 'Kunder och affärer med leveransland.', ['Kunder', 'Affärer']), i('hubspot', 'HubSpot', C, 'Kunder och kontaktuppgifter.', ['Kunder', 'Kontakter']),
    i('shopify', 'Shopify', H, 'Produkter, varianter och order till länder utanför EU.', ['Produkter', 'Order']), i('woo', 'WooCommerce', H, 'Produkter och order.', ['Produkter', 'Order']),
    i('tulltaxan', 'Tullverkets Tulltaxan', T, 'Fildistribution med varukoder, tullsatser och bestämmelser.', ['Varukoder', 'Tullsatser', 'Bestämmelser'], 'Kräver konfigurering'), i('taric', 'EU TARIC', T, 'Unionens integrerade tulltaxa.', ['Varukoder', 'Åtgärder'], 'Kräver konfigurering'), i('a2m', 'EU Access2Markets', T, 'Villkor och tullsatser för export.', ['Exportvillkor', 'Ursprungsregler'], 'Kräver konfigurering'),
    i('dhl', 'DHL', L, 'Bokning och spårning.', ['Sändningar', 'Spårning']), i('ups', 'UPS', L, 'Bokning och spårning.', ['Sändningar', 'Spårning']), i('fedex', 'FedEx', L, 'Bokning och spårning.', ['Sändningar', 'Spårning']), i('postnord', 'PostNord', L, 'Sändningar i Norden.', ['Sändningar', 'Spårning']),
    i('dfds', 'DFDS', L, 'Bokning av vägtransporter i Europa.', ['Bokningar']),
    i('maersk', 'Maersk', L, 'Containerstatus och ankomsttider.', ['Containrar', 'Ankomsttider'], 'Simulerat ansluten', [{ at: at(1, '06:00'), text: 'Uppdatering av ankomsttider', count: 61, ok: true }]),
  ]
}
