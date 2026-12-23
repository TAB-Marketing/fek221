export type ProductStatus =
  | 'Verifierad' | 'Behöver granskas' | 'Saknar varukod' | 'Inaktuell varukod' | 'Möjlig felklassificering' | 'Väntar på komplettering'

export interface Product {
  id: string
  sku: string
  name: string
  category: string
  family: string
  origin: string | null
  supplierId: string
  material: string | null
  usage: string
  code: string | null
  suggested: string | null
  duty: number | null
  lastChecked: string
  status: ProductStatus
  reason: string
  weight: number
  price: number
  image?: string
  erpSynced: boolean
  source: 'Register' | 'Dynamics 365' | 'Filimport' | 'Manuell' | 'AI-klassificering'
  regulationId?: string
}

export interface Party { id: string; name: string; country: string; city: string; contact: string; email: string }
export interface User { id: string; name: string; role: Role; email: string; initials: string; active: boolean }
export type Role = 'Administratör' | 'Logistikansvarig' | 'Tullspecialist' | 'Ekonom' | 'Läsbehörighet'
export type Permission = 'klassificera' | 'godkänna' | 'dokument' | 'försändelser' | 'integrationer' | 'inställningar' | 'uppgifter'

export type ShipmentStatus =
  | 'Utkast' | 'Väntar på dokument' | 'Pågående granskning' | 'Kräver åtgärd' | 'Klar för intern granskning' | 'Godkänd internt' | 'Under transport' | 'Levererad'
export type Mode = 'Sjöfrakt' | 'Flygfrakt' | 'Vägtransport' | 'Järnväg'
export type Risk = 'Låg' | 'Medel' | 'Hög'

export type DocType = 'invoice' | 'packing' | 'bl' | 'spec' | 'coo' | 'cmr' | 'import' | 'export' | 'cert' | 'permit'
export type FieldKey =
  | 'docNo' | 'date' | 'seller' | 'buyer' | 'article' | 'description' | 'quantity' | 'netWeight' | 'grossWeight' | 'packages'
  | 'origin' | 'hsCode' | 'unitPrice' | 'total' | 'currency' | 'incoterm' | 'portLoad' | 'portDischarge' | 'container' | 'material' | 'features'

export interface Box { page: number; x: number; y: number; w: number; h: number }
/** En varurad i ett dokument. Värdena är text, precis som de står i dokumentet. */
export interface DocLine { article: string; description: string; hsCode: string; origin: string; quantity: string; unitPrice: string; netWeight: string; amount: string }
/** Hur säkert varuraderna i en uppladdad fil är lästa. Varje punkt i `issues` blir en varning i granskningen. */
export interface LineReading { issues: string[]; /** Frakt, rabatt och liknande som ingår i totalbeloppet men inte är varor. */ extra?: number; /** Sant när en människa har kontrollerat raderna. */ confirmed?: boolean; /** Summor som räknats ur raderna, eftersom dokumentet inte anger dem. */ derived?: FieldKey[] }
export interface DocRecord {
  reading?: LineReading
  /** Varurader, en per produkt. Saknas i dokument som bara anger sammanlagda uppgifter. */
  lines?: DocLine[]
  /** Sant för ett underlag som laddats upp igen. Det är fortfarande inte det utfärdade dokumentet. */
  draftOnly?: boolean
  /** Varuraderna dokumentet skapades ur, när dokumenttypen själv inte visar rader. Behövs för att kunna ändra uppgifterna senare. */
  facts?: DocLine[]
  id: string
  shipmentId: string
  type: DocType
  fields: Partial<Record<FieldKey, string>>
  version: number
  state: 'Original' | 'Korrigerad version' | 'Utkast' | 'Godkänt utkast'
  source: 'Demo' | 'Uppladdad' | 'Skapad'
  createdAt: string
  createdBy: string
  note?: string
  fileKey?: string
  fileName?: string
  boxes?: Partial<Record<FieldKey, Box>>
}

export type FindingCode = 'NETTOVIKT' | 'BRUTTOVIKT' | 'KOLLIN' | 'URSPRUNG' | 'ANTAL' | 'ARTIKEL' | 'KLASSIFICERING' | 'BESKRIVNING' | 'PARTER' | 'BELOPP' | 'LEVERANSVILLKOR' | 'SAKNAT_DOKUMENT' | 'DATUM' | 'RADER'
export interface FindingRef { docId: string; type: DocType; field: FieldKey; value: string; location: string; deviates: boolean }
export interface Finding {
  id: string
  code: FindingCode
  severity: 'Kritiskt fel' | 'Varning'
  title: string
  what: string
  /** Samma innehåll som `what`, uppdelat när avvikelsen gäller flera saker. */
  points?: string[]
  refs: FindingRef[]
  registry?: string
  consequence: string
  recommendation: string
  fix: { type: DocType; field: FieldKey; value: string }[]
  missing?: DocType
  state: 'Öppen' | 'Komplettering begärd' | 'Utkast skapat' | 'Åtgärdad'
}
export interface Check {
  key: string
  label: string
  group: 'Mellan dokument' | 'Mot produktregistret' | 'Mot regler'
  values: Partial<Record<DocType, string>>
  registry?: string
  status: 'Godkänd' | 'Fel' | 'Varning' | 'Ej kontrollerbar'
  finding?: FindingCode
  note?: string
}

/** En avvikelse som har identifierats under granskningen av en försändelse, med värdena före och efter rättning. */
export interface Baseline {
  id: string; title: string; severity: Finding['severity']; label: string
  before: { source: string; value: string; deviates: boolean; type?: DocType; field?: FieldKey }[]
  registry?: string
  after?: { source: string; value: string }[]
}
export interface ReviewRun { at: string; user: string; checks: number; passed: number; findings: number; label: string }
export interface Shipment {
  id: string
  direction: 'Import' | 'Export'
  unit: 'Göteborg' | 'Stockholm'
  supplierId: string
  customerId: string
  from: string
  to: string
  fromPlace: string
  toPlace: string
  mode: Mode
  etd: string
  eta: string
  lines: { productId: string; qty: number }[]
  value: number
  incoterm: string
  freight: number
  packages: number
  status: ShipmentStatus
  ownerId: string
  findings: Finding[]
  reviewed: boolean
  recheck?: string
  runs: ReviewRun[]
  inject: FindingCode[]
}

export interface FreightParty { name: string; address: string; country: string; contact: string; email: string }
/** Uppgifterna som skickas till en transportör. Oberoende av vilken transportör eller samlingstjänst som tar emot dem. */
export interface BookingRequest {
  shipmentId: string; carrierId: string; mode: Mode; incoterm: string; date: string; from: string; to: string
  sender: FreightParty; receiver: FreightParty
  goods: { description: string; packages: number; packageType: string; grossKg: number; hsCodes: string[]; invoiceNo: string; packingListNo: string }
  volumeM3: number; dangerousGoods: boolean; note: string
}
export interface FreightBooking { ref: string; carrier: string; status: 'Bokad' | 'Avbokad'; simulated: boolean; request: BookingRequest; at: string; by: string; cancelledAt?: string; cancelledBy?: string }

export interface Comment { id: string; ref: string; user: string; at: string; text: string }
export interface Task {
  id: string; title: string; description: string; assigneeId: string; priority: 'Låg' | 'Normal' | 'Hög'; due: string
  status: 'Öppen' | 'Pågår' | 'Löst'; ref?: { kind: 'product' | 'shipment' | 'regulation'; id: string }; createdAt: string; auto?: boolean
}
export type NotificationKind = 'Dokument' | 'Produkter' | 'Regeländringar' | 'Integrationer' | 'Uppgifter'
export interface Notification { id: string; kind: NotificationKind; title: string; body: string; at: string; read: boolean; to: string }

export interface AuditEntry {
  id: string; at: string; user: string; area: 'Klassificering' | 'Dokument' | 'Försändelse' | 'Regelbevakning' | 'Integration' | 'Uppgift' | 'Inställning' | 'Produkt'
  action: string; object: string; link?: string; before?: string; after?: string; ai?: string; decision?: string; ruleVersion: string; docs?: string[]
}

export type RegCategory =
  | 'Ändrade varukoder' | 'Förändrade tullsatser' | 'Importrestriktioner' | 'Exportrestriktioner' | 'Sanktioner' | 'Antidumpningstullar'
  | 'Förändrade dokumentationskrav' | 'Handelsavtal' | 'Ursprungskrav'
export interface Regulation {
  id: string; title: string; category: RegCategory; published: string; effective: string; countries: string[]; codes: string[]
  summary: string; action: string; source: string; url?: string; simulated: boolean
  match: { families?: string[]; origins?: string[]; codes?: string[]; none?: boolean }
  dutyDelta?: number
  remap?: { from: string; to: string }
  newDuty?: number
  status: 'Ny' | 'Pågår' | 'Hanterad'
  live: boolean
  assigneeId?: string
}
