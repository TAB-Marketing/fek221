import { rateFor, type Rate } from './tulldata'

/**
 * Utdrag ur KN-strukturen som demon använder. Koderna följer KN 2026, men texterna är förkortade
 * och satserna här är bara reservvärden. `tariff` ersätter dem med satsen ur TARIC-filen (npm run tulldata) och märker dem annars som ej verifierade.
 * `duty: null` betyder att demon medvetet inte anger någon sats utan hänvisar till Tulltaxan.
 * `taric: null` betyder att de två sista siffrorna måste fastställas i Tulltaxan.
 * I drift ersätts modulen av en TariffSource, se services/ports.ts.
 */
export interface TariffLine { text: string; duty: number | null; taric: string | null; simulated?: boolean; retired?: boolean }

/** En rad ur utdraget med besked om var tullsatsen kommer ifrån. */
export interface RatedLine extends TariffLine { rate: Rate }

export const RULE_VERSION = 'KN 2026 · demoutdrag'

export const TARIFF: Record<string, TariffLine> = {
  '94013100': { text: 'Svängbara sitsmöbler med höj- och sänkbar sits, av trä', duty: 0, taric: '9401310000' },
  '94013900': { text: 'Svängbara sitsmöbler med höj- och sänkbar sits, andra än av trä', duty: 0, taric: '9401390000' },
  '94013000': { text: 'Svängbara sitsmöbler (upphört nummer, delades 2022 i 9401 31 och 9401 39)', duty: null, taric: null, retired: true },
  '94016100': { text: 'Andra sitsmöbler med trästomme, stoppade', duty: 0, taric: '9401610000' },
  '94016900': { text: 'Andra sitsmöbler med trästomme, inte stoppade', duty: 0, taric: '9401690000' },
  '94017100': { text: 'Andra sitsmöbler med metallstomme, stoppade', duty: 0, taric: '9401710000' },
  '94017900': { text: 'Andra sitsmöbler med metallstomme, inte stoppade', duty: 0, taric: '9401790000' },
  '94018000': { text: 'Andra sitsmöbler', duty: 0, taric: '9401800000' },
  '94029000': { text: 'Möbler för medicinskt eller kirurgiskt bruk, andra', duty: 0, taric: '9402900000' },
  '94031051': { text: 'Kontorsmöbler av metall, höjd högst 80 cm: skrivbord', duty: 0, taric: '9403105100' },
  '94031058': { text: 'Kontorsmöbler av metall, höjd högst 80 cm: andra', duty: 0, taric: null },
  '94033011': { text: 'Kontorsmöbler av trä, höjd högst 80 cm: skrivbord', duty: 0, taric: null },
  '94032080': { text: 'Andra möbler av metall', duty: 0, taric: null },
  '61091000': { text: 'T-tröjor och undertröjor av trikå, av bomull', duty: 12, taric: null },
  '61099020': { text: 'T-tröjor av trikå, av ull eller konstfibrer', duty: 12, taric: null },
  '61102091': { text: 'Tröjor, pullovrar o.d. av trikå, av bomull, för män eller pojkar', duty: 12, taric: '6110209100' },
  '61102099': { text: 'Tröjor, pullovrar o.d. av trikå, av bomull, för kvinnor eller flickor', duty: 12, taric: null },
  '61103091': { text: 'Tröjor, pullovrar o.d. av trikå, av konstfibrer, för män eller pojkar', duty: 12, taric: null },
  '62052000': { text: 'Skjortor för män eller pojkar, av bomull, vävda', duty: 12, taric: null },
  '94052140': { text: 'Elektriska bords- och golvlampor, enbart för LED, av plast', duty: 4.7, taric: null },
  '94052190': { text: 'Elektriska bords- och golvlampor, enbart för LED, av annat material', duty: 2.7, taric: null },
  '94054231': { text: 'Andra elektriska belysningsarmaturer, enbart för LED, av plast', duty: 4.7, taric: null },
  '94054239': { text: 'Andra elektriska belysningsarmaturer, enbart för LED, av annat material', duty: 2.7, taric: '9405423990' },
  '9405423995': { text: 'Bärbara LED-arbetslampor med metallhölje (påhittat nummer för demoscenario)', duty: 3.7, taric: '9405423995', simulated: true },
  '85131000': { text: 'Bärbara elektriska lampor med egen strömkälla', duty: 5.7, taric: null },
  '76169990': { text: 'Andra varor av aluminium', duty: 6, taric: '7616999099' },
  '73269030': { text: 'Stegar och trappstegar av järn eller stål', duty: 2.7, taric: null },
  '84713000': { text: 'Bärbara datorer, vikt högst 10 kg', duty: 0, taric: '8471300000' },
  '84714100': { text: 'Andra datorer med centralenhet samt in- och utenhet i samma hölje', duty: 0, taric: null },
  '64039996': { text: 'Skor med överdel av läder, täcker inte ankeln, för män', duty: 8, taric: null },
  '64039998': { text: 'Skor med överdel av läder, täcker inte ankeln, för kvinnor', duty: 7, taric: null },
  '64039196': { text: 'Skor med överdel av läder, täcker ankeln, för män', duty: 8, taric: null },
  '64035995': { text: 'Skor med yttersula och överdel av läder, för män', duty: 8, taric: null },
  '96170000': { text: 'Termosflaskor och andra vakuumkärl', duty: 6.7, taric: '9617000000' },
  '73239300': { text: 'Hushållsartiklar av rostfritt stål', duty: 3.2, taric: '7323930090' },
  '39249000': { text: 'Hushållsartiklar av plast, andra', duty: 6.5, taric: null },
  '76151080': { text: 'Hushållsartiklar av aluminium, andra', duty: 6, taric: null },
  '85183000': { text: 'Hörlurar och öronsnäckor, även kombinerade med mikrofon', duty: 0, taric: null },
  '85176200': { text: 'Apparater för mottagning, omvandling och sändning av tal, bild eller data', duty: 0, taric: null },
  '61161020': { text: 'Handskar av trikå, överdragna med gummi', duty: 8, taric: '6116102091' },
  '61161080': { text: 'Handskar av trikå, överdragna med plast', duty: 8.9, taric: null },
  '42032910': { text: 'Skyddshandskar av läder', duty: 9, taric: null },
  '40151900': { text: 'Handskar av gummi, andra', duty: 2.7, taric: null },
  '82032000': { text: 'Tänger, avbitare och liknande handverktyg', duty: 1.7, taric: null },
  '82041100': { text: 'Skruvnycklar, inte ställbara', duty: 1.7, taric: null },
  '82054000': { text: 'Skruvmejslar', duty: 3.7, taric: null },
  '84672110': { text: 'Borrmaskiner, handhållna, batteridrivna', duty: 2.7, taric: null },
  '84716060': { text: 'Tangentbord', duty: 0, taric: null },
  '84716070': { text: 'Andra in- och utenheter, exempelvis datormöss', duty: 0, taric: null },
  '85285210': { text: 'Bildskärmar för datorer', duty: 0, taric: null },
  '48201030': { text: 'Anteckningsböcker, brevblock och liknande', duty: 0, taric: null },
  '96081010': { text: 'Kulspetspennor med flytande bläck', duty: 3.7, taric: null },
  '39261000': { text: 'Kontors- och skolartiklar av plast', duty: 6.5, taric: null },
  '69111000': { text: 'Bords- och köksartiklar av porslin', duty: 12, taric: null },
  '63026000': { text: 'Toalett- och kökshanddukar av bomullsfrotté', duty: 12, taric: null },
  '95069190': { text: 'Redskap för fysisk träning, andra', duty: 2.7, taric: null },
  '65061010': { text: 'Skyddshjälmar av plast', duty: 2.7, taric: null },
  '90049010': { text: 'Skyddsglasögon med linser av plast', duty: 2.9, taric: null },
  '39232100': { text: 'Säckar och påsar av etenpolymerer', duty: 6.5, taric: null },
  '48191000': { text: 'Kartonger och askar av wellpapp', duty: 0, taric: null },
  '42029291': { text: 'Väskor med utsida av textilmaterial, andra', duty: 2.7, taric: null },
  '62113310': { text: 'Arbets- och skyddskläder av konstfibrer, för män', duty: 12, taric: null },
  '94036090': { text: 'Andra trämöbler', duty: 0, taric: null },
}

export const norm = (c?: string | null) => (c ?? '').replace(/\s/g, '')
export const tariff = (c?: string | null): RatedLine | undefined => {
  const n = norm(c)
  const t = TARIFF[n] ?? TARIFF[n.slice(0, 8)]
  if (!t) return undefined
  if (t.simulated) return { ...t, rate: { status: 'simulated', duty: null } }
  const rate = rateFor(n.length === 10 ? n : n.slice(0, 8))
  return { ...t, duty: rate.status === 'unverified' ? t.duty : rate.duty, rate }
}
export const kn8 = (c?: string | null) => norm(c).slice(0, 8)

export const COUNTRIES: Record<string, { name: string; eu: boolean; lat: number; lon: number; en: string }> = {
  CN: { name: 'Kina', eu: false, lat: 31.2, lon: 121.5, en: 'China' },
  VN: { name: 'Vietnam', eu: false, lat: 10.8, lon: 106.7, en: 'Vietnam' },
  IN: { name: 'Indien', eu: false, lat: 19, lon: 72.8, en: 'India' },
  BD: { name: 'Bangladesh', eu: false, lat: 22.3, lon: 91.8, en: 'Bangladesh' },
  TR: { name: 'Turkiet', eu: false, lat: 41, lon: 29, en: 'Turkey' },
  TW: { name: 'Taiwan', eu: false, lat: 25, lon: 121.5, en: 'Taiwan' },
  JP: { name: 'Japan', eu: false, lat: 35.4, lon: 139.6, en: 'Japan' },
  US: { name: 'USA', eu: false, lat: 40.7, lon: -74, en: 'United States' },
  GB: { name: 'Storbritannien', eu: false, lat: 51.9, lon: 1.3, en: 'United Kingdom' },
  NO: { name: 'Norge', eu: false, lat: 59.9, lon: 10.7, en: 'Norway' },
  CH: { name: 'Schweiz', eu: false, lat: 47.4, lon: 8.5, en: 'Switzerland' },
  SE: { name: 'Sverige', eu: true, lat: 57.7, lon: 11.9, en: 'Sweden' },
  DE: { name: 'Tyskland', eu: true, lat: 53.5, lon: 10, en: 'Germany' },
  PL: { name: 'Polen', eu: true, lat: 54.4, lon: 18.7, en: 'Poland' },
  IT: { name: 'Italien', eu: true, lat: 44.4, lon: 8.9, en: 'Italy' },
  PT: { name: 'Portugal', eu: true, lat: 41.1, lon: -8.6, en: 'Portugal' },
  DK: { name: 'Danmark', eu: true, lat: 55.7, lon: 12.6, en: 'Denmark' },
  FI: { name: 'Finland', eu: true, lat: 60.2, lon: 24.9, en: 'Finland' },
}
export const country = (c?: string | null) => (c ? COUNTRIES[c]?.name ?? c : 'Saknas')
export const isEu = (c?: string | null) => !!c && !!COUNTRIES[c]?.eu
export const countryFromText = (t: string): string | null => {
  const s = t.toLowerCase()
  const alias: Record<string, string> = { 'p.r. china': 'CN', prc: 'CN', 'viet nam': 'VN', uk: 'GB', usa: 'US', 'made in china': 'CN' }
  for (const [k, v] of Object.entries(alias)) if (s.includes(k)) return v
  for (const [k, v] of Object.entries(COUNTRIES)) if (s.includes(v.name.toLowerCase()) || s.includes(v.en.toLowerCase())) return k
  return COUNTRIES[t.trim().toUpperCase()] ? t.trim().toUpperCase() : null
}
