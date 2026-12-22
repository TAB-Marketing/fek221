import type { Party, Role, User, Permission } from './types'

const p = (id: string, name: string, country: string, city: string, contact: string): Party => ({
  id, name, country, city, contact,
  email: `export@${name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').split(' ').slice(0, 2).join('-')}.example`,
})
/** Samtliga företag och personer är fiktiva. Adresserna använder den reserverade toppdomänen .example. */
export const SUPPLIERS: Party[] = [
  p('S01', 'Shanghai Office Equipment Co., Ltd.', 'CN', 'Shanghai', 'Li Wen'),
  p('S02', 'Ningbo Brightline Lighting Co., Ltd.', 'CN', 'Ningbo', 'Zhang Rui'),
  p('S03', 'Shenzhen Aurasonic Technology Ltd.', 'CN', 'Shenzhen', 'Chen Yu'),
  p('S04', 'Guangzhou Hometide Trading Co.', 'CN', 'Guangzhou', 'Wu Jie'),
  p('S05', 'Hangzhou Steelform Household Ltd.', 'CN', 'Hangzhou', 'Xu Lan'),
  p('S06', 'Qingdao Riseladder Metal Works', 'CN', 'Qingdao', 'Sun Hao'),
  p('S07', 'Saigon Woodcraft JSC', 'VN', 'Ho Chi Minh-staden', 'Nguyen An'),
  p('S08', 'Mekong Garment Partners', 'VN', 'Ho Chi Minh-staden', 'Tran Minh'),
  p('S09', 'Chittagong Knit Group', 'BD', 'Chittagong', 'Rahim Karim'),
  p('S10', 'Mumbai Leather Exports Pvt.', 'IN', 'Mumbai', 'Asha Rao'),
  p('S11', 'Chennai Safety Gear Ltd.', 'IN', 'Chennai', 'Dev Iyer'),
  p('S12', 'Izmir Tekstil Atölyesi', 'TR', 'Izmir', 'Deniz Kaya'),
  p('S13', 'Bosporus Porselen A.S.', 'TR', 'Istanbul', 'Ege Demir'),
  p('S14', 'Taipei Compute Systems Inc.', 'TW', 'Taipei', 'Lin Mei'),
  p('S15', 'Yokohama Precision Tools K.K.', 'JP', 'Yokohama', 'Sato Ren'),
  p('S16', 'Hudson Fitness Supply LLC', 'US', 'New York', 'Taylor Reed'),
  p('S17', 'Harwich Workwear Ltd.', 'GB', 'Harwich', 'Robin Clarke'),
  p('S18', 'Hanse Büromöbel GmbH', 'DE', 'Hamburg', 'Kim Vogel'),
  p('S19', 'Gdansk Meble Sp. z o.o.', 'PL', 'Gdańsk', 'Ola Nowak'),
  p('S20', 'Calzature Riviera S.r.l.', 'IT', 'Genua', 'Andrea Conti'),
  p('S21', 'Porto Têxteis Lda.', 'PT', 'Porto', 'Alex Sousa'),
  p('S22', 'Fjordverktøy AS', 'NO', 'Oslo', 'Kari Lie'),
]
export const CUSTOMERS: Party[] = [
  p('K00', 'Nordic Trade AB', 'SE', 'Göteborg', 'Alexander Hvittfeldt'),
  p('K01', 'Västkontor Inredning AB', 'SE', 'Göteborg', 'Sam Lindahl'),
  p('K02', 'Mälardalens Kontorslager AB', 'SE', 'Stockholm', 'Robin Ek'),
  p('K03', 'Byggmax Demo Handel AB'.replace('max', 'gross'), 'SE', 'Stockholm', 'Kim Sand'),
  p('K04', 'Fjällsport Retail AB', 'SE', 'Göteborg', 'Lo Berg'),
  p('K05', 'Oslo Kontorpartner AS', 'NO', 'Oslo', 'Eli Hagen'),
  p('K06', 'Zürich Arbeitswelt AG', 'CH', 'Zürich', 'Nico Frei'),
  p('K07', 'Thames Interiors Ltd.', 'GB', 'Harwich', 'Jo Marsh'),
  p('K08', 'Aarhus Erhverv ApS', 'DK', 'Köpenhamn', 'Mika Holm'),
  p('K09', 'Helsingin Työtila Oy', 'FI', 'Helsingfors', 'Aino Laine'),
  p('K10', 'Brooklyn Nordic Goods Inc.', 'US', 'New York', 'Casey Hall'),
]
const PARTY = new Map([...SUPPLIERS, ...CUSTOMERS].map((x) => [x.id, x]))
export const party = (id: string): Party => PARTY.get(id) ?? SUPPLIERS[0]

const u = (id: string, name: string, role: Role): User => ({
  id, name, role, active: true, initials: name.split(' ').map((x) => x[0]).join(''),
  email: `${name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(' ', '.')}@nordictrade.example`,
})
export const USERS: User[] = [
  u('U1', 'Alexander Hvittfeldt', 'Administratör'),
  u('U2', 'Elin Sandberg', 'Tullspecialist'),
  u('U3', 'Johan Åkesson', 'Logistikansvarig'),
  u('U4', 'Mira Lindqvist', 'Ekonom'),
  u('U5', 'Oskar Nyman', 'Logistikansvarig'),
  u('U6', 'Sara Holmgren', 'Läsbehörighet'),
]
export const ROLES: Role[] = ['Administratör', 'Logistikansvarig', 'Tullspecialist', 'Ekonom', 'Läsbehörighet']
export const PERMISSIONS: { id: Permission; label: string }[] = [
  { id: 'klassificera', label: 'Klassificera och ändra produkter' },
  { id: 'godkänna', label: 'Godkänna klassificeringar och försändelser internt' },
  { id: 'dokument', label: 'Granska och rätta dokument' },
  { id: 'försändelser', label: 'Skapa och ändra försändelser' },
  { id: 'integrationer', label: 'Hantera integrationer och synkronisering' },
  { id: 'uppgifter', label: 'Skapa och lösa uppgifter' },
  { id: 'inställningar', label: 'Ändra inställningar' },
]
export const DEFAULT_ROLES: Record<Role, Permission[]> = {
  Administratör: ['klassificera', 'godkänna', 'dokument', 'försändelser', 'integrationer', 'uppgifter', 'inställningar'],
  Logistikansvarig: ['dokument', 'försändelser', 'uppgifter'],
  Tullspecialist: ['klassificera', 'godkänna', 'dokument', 'uppgifter'],
  Ekonom: ['uppgifter'],
  Läsbehörighet: [],
}
