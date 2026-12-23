import { isEu, kn8, norm, tariff } from '@/data/nomenclature'

export type Answers = Record<string, string>
export interface Question { id: string; text: string; options: string[]; why: string; detect?: [RegExp, string][] }
export interface Hotspot { x: number; y: number; label: string }
export interface Outcome { code: string | null; confidence: number; alternatives: { code: string; when: string }[]; reasons: string[]; specialist?: string }
export interface Profile {
  id: string; name: string; image: string; sku: string; family: string; category: string; material: string; usage: string; origin: string; supplierId: string; weight: number; price: number
  description: string; keywords: RegExp; hotspots: Hotspot[]; questions: Question[]; preset: Answers; restrictions: string[]; docs: string[]; resolve: (a: Answers) => Outcome
}
const yes = 'Ja', no = 'Nej'
const YN = [yes, no]
const q = (id: string, text: string, options: string[], why: string, detect?: Question['detect']): Question => ({ id, text, options, why, detect })
const out = (code: string | null, confidence: number, reasons: string[], alternatives: [string, string][] = [], specialist?: string): Outcome => ({ code, confidence, reasons, alternatives: alternatives.map(([c, when]) => ({ code: c, when })), specialist })
const GIR1 = 'Klassificeringen utgår från rubrikernas lydelse (allmän tolkningsregel 1) och undernumren (regel 6).'

export const PROFILES: Profile[] = [
  {
    id: 'kontorsstol', name: 'Kontorsstol Nova 500, grå', image: 'kontorsstol', sku: 'KS-5000', family: 'kontorsstol', category: 'Kontorsmöbler', material: 'Aluminium och textil', usage: 'Kontor', origin: 'CN', supplierId: 'S01', weight: 12.8, price: 465,
    description: 'Stoppad kontorsstol med armstöd, hjulkryss och gaspelare.', keywords: /kontorsstol|office chair|skrivbordsstol|arbetsstol|\bstol\b|chair/i,
    hotspots: [{ x: 66, y: 27, label: 'Stoppad rygg i textil' }, { x: 49, y: 53, label: 'Stoppad sits' }, { x: 49, y: 68, label: 'Gaspelare' }, { x: 49, y: 84, label: 'Hjulkryss, blank metall' }],
    questions: [
      q('adjust', 'Är stolen höj- och sänkbar?', YN, 'Avgör om varan hör till undernumren för svängbara stolar med ställbar höjd.', [[/höj-? ?(och|&) ?sänkbar|height adjust|gas ?lift|gaspelare/i, yes]]),
      q('swivel', 'Är stolen roterbar?', YN, 'Undernumret kräver att stolen är både svängbar och ställbar i höjd.', [[/roterbar|svängbar|snurr|swivel/i, yes]]),
      q('frame', 'Vilket material består stommen av?', ['Metall', 'Trä', 'Plast'], 'Skiljer undernumren åt.', [[/stål|metall|alumin|steel|metal/i, 'Metall'], [/trästomme|\bträ\b|wood/i, 'Trä']]),
      q('padded', 'Är stolen stoppad?', YN, 'Påverkar koden om stolen inte är svängbar och ställbar.', [[/stoppad|upholster|klädd/i, yes]]),
      q('use', 'Vad är produktens huvudsakliga användningsområde?', ['Kontor', 'Hem', 'Vård eller behandling'], 'Behandlingsstolar hör till en annan rubrik.', [[/vård|behandling|medicin|tandläk/i, 'Vård eller behandling'], [/kontor|office/i, 'Kontor']]),
    ],
    preset: { adjust: yes, swivel: yes, frame: 'Metall', padded: yes, use: 'Kontor' }, restrictions: ['Ingen särskild importrestriktion ingår i demodatan.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'Ursprungsintyg vid förmånsbehandling'],
    resolve: (a) => {
      if (a.use === 'Vård eller behandling') return out('94029000', 58, ['Stolar för vård eller behandling hör till rubrik 9402, inte 9401.', GIR1], [['94013900', 'om stolen är en vanlig kontorsstol']], 'Rubrik 9402 kräver att stolen är särskilt utformad för medicinskt bruk. Det behöver en specialist bedöma.')
      if (a.adjust === yes && a.swivel === yes) {
        const w = a.frame === 'Trä'
        return out(w ? '94013100' : '94013900', w ? 84 : 94, ['Varan är en sittmöbel och hör till rubrik 9401.', 'Sitsen är både svängbar och ställbar i höjd, vilket pekar ut 9401 31 eller 9401 39.', w ? 'Stommen är av trä, vilket ger 9401 31.' : `Stommen är av ${a.frame.toLowerCase()} och inte av trä, vilket ger 9401 39.`, GIR1],
          [[w ? '94013900' : '94013100', w ? 'om stommen inte är av trä' : 'om stommen är av trä'], ['94017100', 'om stolen inte är svängbar och ställbar i höjd']])
      }
      const c = a.frame === 'Trä' ? (a.padded === yes ? '94016100' : '94016900') : a.frame === 'Plast' ? '94018000' : a.padded === yes ? '94017100' : '94017900'
      return out(c, 86, ['Varan är en sittmöbel och hör till rubrik 9401.', 'Stolen är inte både svängbar och ställbar i höjd. Därför gäller inte 9401 31 eller 9401 39.', `Stomme av ${a.frame.toLowerCase()}${a.frame === 'Plast' ? '' : a.padded === yes ? ' och stoppning' : ' utan stoppning'} avgör undernumret.`, GIR1], [['94013900', 'om stolen både kan roteras och ställas i höjd']])
    },
  },
  {
    id: 'bomullstroja', name: 'Collegetröja Harbour, blå', image: 'bomullstroja', sku: 'CT-5001', family: 'troja', category: 'Kläder', material: '100 % bomull', usage: 'Profilkläder', origin: 'BD', supplierId: 'S09', weight: 0.48, price: 118,
    description: 'Långärmad tröja med ribbad krage, ärmslut och midja.', keywords: /tröja|sweatshirt|college|pullover|t-shirt|jumper/i, hotspots: [{ x: 50, y: 48, label: 'Trikåväv' }, { x: 50, y: 19, label: 'Ribbad krage' }, { x: 17, y: 75, label: 'Ribbat ärmslut' }],
    questions: [
      q('fabric', 'Är tyget stickat (trikå) eller vävt?', ['Stickat', 'Vävt'], 'Kapitel 61 gäller trikå, kapitel 62 vävda kläder.', [[/stickad|trikå|knit|college|sweat/i, 'Stickat'], [/vävd|woven/i, 'Vävt']]),
      q('type', 'Vilken typ av plagg är det?', ['Långärmad tröja', 'T-shirt'], 'T-tröjor har en egen rubrik.', [[/t-shirt|t-tröja/i, 'T-shirt'], [/college|sweat|pullover|långärmad/i, 'Långärmad tröja']]),
      q('fibre', 'Vilken fiber dominerar efter vikt?', ['Bomull', 'Konstfiber'], 'Den dominerande fibern styr undernumret.', [[/bomull|cotton/i, 'Bomull'], [/polyester|konstfiber/i, 'Konstfiber']]),
      q('sex', 'Vem är plagget avsett för?', ['Män', 'Kvinnor'], 'KN skiljer på herr- och damplagg.', [[/\bherr|\bmän\b|\bmen\b/i, 'Män'], [/\bdam|kvinn|women/i, 'Kvinnor']]),
    ],
    preset: { fabric: 'Stickat', type: 'Långärmad tröja', fibre: 'Bomull', sex: 'Män' }, restrictions: ['Fibermärkning enligt förordning (EU) nr 1007/2011 krävs vid försäljning.'], docs: ['Handelsfaktura med fibersammansättning', 'Packlista', 'Transportdokument', 'Ursprungsintyg vid förmånsbehandling'],
    resolve: (a) => {
      if (a.fabric === 'Vävt') return out(a.sex === 'Män' && a.fibre === 'Bomull' ? '62052000' : null, 48, ['Vävda plagg hör till kapitel 62.', 'Plaggtypen behöver beskrivas närmare.'], [['61102091', 'om tyget är trikå']], 'Vävda överdelar har flera möjliga rubriker. Komplettera med plaggtyp och snitt.')
      if (a.type === 'T-shirt') return out(a.fibre === 'Bomull' ? '61091000' : '61099020', 91, ['Plagget är av trikå och hör till kapitel 61.', 'T-tröjor hör till rubrik 6109.', `${a.fibre} dominerar efter vikt.`, GIR1], [['61102091', 'om plagget är en långärmad tröja']])
      if (a.fibre === 'Konstfiber') return out(a.sex === 'Män' ? '61103091' : null, a.sex === 'Män' ? 87 : 55, ['Plagget är en tröja av trikå och hör till rubrik 6110.', 'Konstfiber dominerar, vilket ger 6110 30.'], [['61102091', 'om bomull dominerar']], a.sex === 'Män' ? undefined : 'Demoutdraget saknar numret för dammodellen. Fastställ koden i Tulltaxan.')
      const m = a.sex === 'Män'
      return out(m ? '61102091' : '61102099', 91, ['Plagget är en tröja av trikå och hör till rubrik 6110.', 'Bomull dominerar efter vikt, vilket ger 6110 20.', `Modellen är avsedd för ${a.sex.toLowerCase()}, vilket avgör de två sista KN-siffrorna.`, GIR1], [[m ? '61102099' : '61102091', m ? 'om modellen är avsedd för kvinnor' : 'om modellen är avsedd för män'], ['61091000', 'om plagget är en t-shirt']])
    },
  },
  {
    id: 'led', name: 'LED-arbetslampa Beam 50, gul', image: 'led', sku: 'LA-5002', family: 'led-arbetslampa', category: 'Belysning', material: 'Pressgjutet aluminium', usage: 'Bygg och verkstad', origin: 'CN', supplierId: 'S02', weight: 2.3, price: 289,
    description: 'Bärbar arbetslampa på golvstativ, nätansluten.', keywords: /arbetslampa|work ?light|strålkastare|led.*lampa|lampa/i, hotspots: [{ x: 47, y: 45, label: 'LED-panel' }, { x: 50, y: 16, label: 'Bärhandtag' }, { x: 89, y: 85, label: 'Nätkabel' }],
    questions: [
      q('power', 'Hur strömförsörjs lampan?', ['Elnätet', 'Eget batteri'], 'Bärbara lampor med egen strömkälla hör till rubrik 8513.', [[/batteri|uppladdningsbar|battery/i, 'Eget batteri'], [/230 ?v|nätanslut|mains/i, 'Elnätet']]),
      q('led', 'Är lampan gjord för enbart LED-ljuskällor?', YN, 'Sedan 2022 finns egna undernummer för LED.', [[/\bled\b/i, yes]]),
      q('housing', 'Vilket material har höljet?', ['Metall', 'Plast'], 'Avgör KN-numret.', [[/alumin|metall|stål|metal/i, 'Metall'], [/plast|abs/i, 'Plast']]),
      q('place', 'Är det en bords- eller golvlampa för inredning?', YN, 'Sådana lampor har ett eget undernummer.', [[/bordslampa|skrivbordslampa|desk lamp/i, yes], [/bygg|verkstad|work ?light|arbetslampa/i, no]]),
    ],
    preset: { power: 'Elnätet', led: yes, housing: 'Metall', place: no }, restrictions: ['CE-märkning krävs, bland annat enligt lågspännings- och RoHS-direktiven.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'EU-försäkran om överensstämmelse'],
    resolve: (a) => {
      if (a.power === 'Eget batteri') return out('85131000', 83, ['Lampan är bärbar och drivs av en egen strömkälla. Den hör därför till rubrik 8513.', GIR1], [['94054239', 'om lampan ansluts till elnätet']])
      if (a.led === no) return out(null, 35, ['Lampor som inte är gjorda för enbart LED har andra undernummer i rubrik 9405.'], [['94054239', 'om lampan bara kan användas med LED']], 'Demoutdraget omfattar bara LED-armaturer.')
      const m = a.housing === 'Metall'
      if (a.place === yes) return out(m ? '94052190' : '94052140', 86, ['Belysningsarmaturer hör till rubrik 9405.', 'Bords- och golvlampor för enbart LED har undernummer 9405 21.', `Höljet är av ${a.housing.toLowerCase()}.`, GIR1], [['94054239', 'om lampan är en arbetslampa']])
      return out(m ? '94054239' : '94054231', 88, ['Belysningsarmaturer hör till rubrik 9405.', 'Lampan är nätansluten, gjord för enbart LED och inte en bordslampa. Det ger 9405 42.', `Höljet är av ${a.housing.toLowerCase()}, vilket avgör KN-numret.`, GIR1], [[m ? '94054231' : '94054239', m ? 'om höljet är av plast' : 'om höljet är av metall'], ['85131000', 'om lampan drivs av eget batteri']])
    },
  },
  {
    id: 'stege', name: 'Trappstege Step 5, aluminium', image: 'stege', sku: 'ST-5003', family: 'stege', category: 'Stegar och ställningar', material: 'Aluminium', usage: 'Bygg och lager', origin: 'CN', supplierId: 'S06', weight: 5.9, price: 340,
    description: 'Hopfällbar trappstege med fem steg och skyddsbygel.', keywords: /stege|ladder|trappstege/i, hotspots: [{ x: 45, y: 53, label: 'Fem steg' }, { x: 44, y: 24, label: 'Plattform' }, { x: 57, y: 60, label: 'Hopfällbart stöd' }],
    questions: [q('mat', 'Vilket material är stegen gjord av?', ['Aluminium', 'Stål', 'Trä', 'Glasfiber'], 'Stegar klassificeras efter material.', [[/alumin/i, 'Aluminium'], [/stål|steel/i, 'Stål'], [/\bträ\b|wood/i, 'Trä'], [/glasfiber/i, 'Glasfiber']]), q('type', 'Är stegen fristående eller en del av en byggnadsställning?', ['Fristående', 'Del av ställning'], 'Delar till konstruktioner hör till rubrik 7610.', [[/trappstege|step ladder/i, 'Fristående']])],
    preset: { mat: 'Aluminium', type: 'Fristående' }, restrictions: ['Produktsäkerhetskrav gäller. Kontrollera märkning enligt EN 131.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'Ursprungsintyg vid risk för tilläggstull'],
    resolve: (a) => {
      if (a.type === 'Del av ställning') return out(null, 38, ['Delar till konstruktioner kan höra till rubrik 7610 eller 7308.'], [['76169990', 'om stegen är fristående']], 'Gränsen mellan stege och konstruktionsdel behöver bedömas av en specialist.')
      if (a.mat === 'Stål') return out('73269030', 85, ['Stegar av stål har ett eget KN-nummer i rubrik 7326.', GIR1], [['76169990', 'om stegen är av aluminium']])
      if (a.mat !== 'Aluminium') return out(null, 34, [`Stegar av ${a.mat.toLowerCase()} klassificeras i materialets eget kapitel.`], [['76169990', 'om stegen är av aluminium']], 'Demoutdraget omfattar bara stegar av aluminium och stål.')
      return out('76169990', 82, ['Aluminium har ingen egen rubrik för stegar. Fristående stegar hamnar därför bland andra varor av aluminium.', 'Rubrik 7615 gäller hushållsartiklar och är mindre träffande.', GIR1], [['73269030', 'om stegen är av stål']])
    },
  },
  {
    id: 'laptop', name: 'Bärbar dator Lumen 15', image: 'laptop', sku: 'BD-5004', family: 'laptop', category: 'IT-utrustning', material: 'Aluminium', usage: 'Kontor', origin: 'TW', supplierId: 'S14', weight: 1.7, price: 9400,
    description: 'Bärbar dator med 15-tums skärm och inbyggt tangentbord.', keywords: /bärbar dator|laptop|notebook|computer/i, hotspots: [{ x: 62, y: 38, label: 'Bildskärm' }, { x: 46, y: 63, label: 'Tangentbord' }, { x: 34, y: 68, label: 'Styrplatta' }],
    questions: [q('weight', 'Väger datorn högst 10 kg?', YN, 'Viktgränsen ingår i numrets lydelse.', [[/\b[0-9](,\d)? ?kg/i, yes]]), q('parts', 'Har den processor, tangentbord och bildskärm i samma enhet?', YN, 'Alla tre delar krävs för numret.', [[/laptop|bärbar dator|notebook/i, yes]])],
    preset: { weight: yes, parts: yes }, restrictions: ['CE-märkning krävs. Kontrollera exportkontroll för vissa destinationer.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'EU-försäkran om överensstämmelse'],
    resolve: (a) => (a.weight === yes && a.parts === yes ? out('84713000', 97, ['Varan är en automatisk databehandlingsmaskin och hör till rubrik 8471.', 'Den väger högst 10 kg och har processor, tangentbord och skärm. Det uppfyller lydelsen i 8471 30.', GIR1], [['84714100', 'om datorn väger mer än 10 kg']]) : a.parts === yes ? out('84714100', 80, ['Datorn väger mer än 10 kg och uppfyller inte 8471 30.', GIR1], [['84713000', 'om datorn väger högst 10 kg']]) : out(null, 40, ['Utan alla tre delarna är varan ingen komplett bärbar dator.'], [['84713000', 'om alla delar ingår']], 'Ofullständiga datorer och delar behöver bedömas av en specialist.')),
  },
  {
    id: 'skrivbord', name: 'Höj- och sänkbart skrivbord Lift 160', image: 'skrivbord', sku: 'SB-5005', family: 'skrivbord', category: 'Kontorsmöbler', material: 'Stålstativ, skiva av ekfaner', usage: 'Kontor', origin: 'DE', supplierId: 'S18', weight: 36, price: 3150,
    description: 'Elektriskt höj- och sänkbart skrivbord, 62–127 cm.', keywords: /skrivbord|desk|höj.*bord/i, hotspots: [{ x: 45, y: 27, label: 'Skiva med träfaner' }, { x: 28, y: 52, label: 'Teleskopben i stål' }, { x: 62, y: 36, label: 'Manöverpanel' }],
    questions: [q('frame', 'Vad består stativet av?', ['Metall', 'Trä'], 'Materialet i den bärande konstruktionen väger tungt.', [[/stål|metall|steel/i, 'Metall']]), q('use', 'Är bordet av en typ som används på kontor?', YN, 'Kontorsmöbler har egna undernummer.', [[/kontor|office/i, yes]]), q('height', 'Vilken höjd har bordet i lägsta läget?', ['Högst 80 cm', 'Över 80 cm'], 'KN skiljer på höjd upp till och över 80 cm.', [[/6\d ?(–|-|cm)/, 'Högst 80 cm']])],
    preset: { frame: 'Metall', use: yes, height: 'Högst 80 cm' }, restrictions: ['CE-märkning krävs eftersom bordet har elmotor.'], docs: ['Handelsfaktura', 'Transportdokument', 'EU-försäkran om överensstämmelse'],
    resolve: (a) => {
      if (a.use === no) return out(a.frame === 'Metall' ? '94032080' : null, 60, ['Möbler som inte är av kontorstyp hör till andra undernummer i rubrik 9403.'], [['94031051', 'om bordet är en kontorsmöbel']], 'Användningsområdet är avgörande och bör styrkas.')
      if (a.height === 'Över 80 cm') return out(null, 45, ['Kontorsmöbler över 80 cm har andra KN-nummer.'], [['94031051', 'om lägsta höjden är högst 80 cm']], 'Höjden behöver bedömas eftersom bordet är ställbart.')
      const m = a.frame === 'Metall'
      return out(m ? '94031051' : '94033011', 71, ['Varan är en kontorsmöbel och hör till rubrik 9403.', m ? 'Stålstativet ger möbeln dess huvudsakliga karaktär (allmän tolkningsregel 3 b).' : 'Bordet är huvudsakligen av trä.', 'Bordet är högst 80 cm i lägsta läget men når över 80 cm i högsta. Det gör valet osäkert.'], [[m ? '94033011' : '94031051', m ? 'om träskivan anses ge varan dess karaktär' : 'om metallstativet anses ge varan dess karaktär'], ['94032080', 'om bordet inte är av kontorstyp']], 'Både material och höjd kan tolkas på mer än ett sätt. Överväg ett bindande klassificeringsbesked (BKB).')
    },
  },
  {
    id: 'skor', name: 'Lågsko Marstrand, brun', image: 'skor', sku: 'LS-5006', family: 'skor', category: 'Skor', material: 'Kalvskinn, gummisula', usage: 'Profilkläder', origin: 'IN', supplierId: 'S10', weight: 0.94, price: 520,
    description: 'Snörsko i brunt skinn med gummisula.', keywords: /sko\b|skor|skinnsko|lågsko|shoe|derby/i, hotspots: [{ x: 47, y: 60, label: 'Överdel av läder' }, { x: 56, y: 73, label: 'Yttersula av gummi' }, { x: 73, y: 36, label: 'Låg skaftkant' }],
    questions: [q('upper', 'Vilket material har överdelen?', ['Läder', 'Textil', 'Plast'], 'Överdelens material styr rubriken.', [[/skinn|läder|leather/i, 'Läder'], [/textil|canvas/i, 'Textil']]), q('sole', 'Vilket material har yttersulan?', ['Gummi eller plast', 'Läder'], 'Yttersulan styr undernumret.', [[/gummi|rubber|plastsula/i, 'Gummi eller plast'], [/lädersula/i, 'Läder']]), q('ankle', 'Täcker skon ankeln?', YN, 'Avgör undernumret.', [[/lågsko|derby/i, no], [/känga|boot/i, yes]]), q('sex', 'Vem är skon avsedd för?', ['Män', 'Kvinnor'], 'KN skiljer på herr- och damskor.', [[/\bherr|\bmen\b/i, 'Män'], [/\bdam|women/i, 'Kvinnor']])],
    preset: { upper: 'Läder', sole: 'Gummi eller plast', ankle: no, sex: 'Män' }, restrictions: ['Materialmärkning av skor krävs vid försäljning inom EU.'], docs: ['Handelsfaktura med materialuppgift', 'Packlista', 'Transportdokument', 'Ursprungsintyg vid förmånsbehandling'],
    resolve: (a) => {
      if (a.upper !== 'Läder') return out(null, 36, [`Skor med överdel av ${a.upper.toLowerCase()} hör till en annan rubrik än 6403.`], [['64039996', 'om överdelen är av läder']], 'Demoutdraget omfattar bara skor med läderöverdel.')
      if (a.sole === 'Läder') return a.sex === 'Män' && a.ankle === no ? out('64035995', 84, ['Överdelen är av läder, vilket ger rubrik 6403.', 'Yttersula av läder ger 6403 59 när skon inte täcker ankeln.', GIR1], [['64039996', 'om yttersulan är av gummi']]) : out(null, 50, ['Skor med lädersula har flera undernummer.'], [['64035995', 'om skon är en låg herrsko']], 'Demoutdraget saknar numret för den här modellen.')
      if (a.ankle === yes) return a.sex === 'Män' ? out('64039196', 85, ['Överdelen är av läder, vilket ger rubrik 6403.', 'Skon täcker ankeln, vilket ger 6403 91.', GIR1], [['64039996', 'om skon inte täcker ankeln']]) : out(null, 50, ['Skon täcker ankeln, vilket ger 6403 91.'], [['64039196', 'om skon är avsedd för män']], 'Demoutdraget saknar numret för dammodellen.')
      const m = a.sex === 'Män'
      return out(m ? '64039996' : '64039998', 90, ['Överdelen är av läder och yttersulan av gummi eller plast. Det ger rubrik 6403.', 'Skon täcker inte ankeln, vilket ger 6403 99.', 'Innersulan antas vara minst 24 cm.', GIR1], [[m ? '64039998' : '64039996', m ? 'om skon är avsedd för kvinnor' : 'om skon är avsedd för män'], ['64039196', 'om skon täcker ankeln']])
    },
  },
  {
    id: 'flaska', name: 'Vattenflaska Fjäll 0,5 l, rostfri', image: 'flaska', sku: 'VF-5007', family: 'vattenflaska', category: 'Hem och kök', material: 'Rostfritt stål', usage: 'Profilprodukter', origin: 'CN', supplierId: 'S05', weight: 0.21, price: 54,
    description: 'Vattenflaska i borstat rostfritt stål med skruvlock.', keywords: /flaska|bottle|termos|flask/i, hotspots: [{ x: 50, y: 60, label: 'Borstat rostfritt stål' }, { x: 50, y: 25, label: 'Skruvlock i plast' }],
    questions: [q('vacuum', 'Har flaskan dubbla väggar med vakuumisolering?', YN, 'Vakuumkärl har en egen rubrik med annan tullsats. Det syns inte på en bild.', [[/vakuum|termos|isolerad|vacuum|insulated/i, yes], [/enkelvägg|single wall/i, no]]), q('mat', 'Vilket material består flaskan av?', ['Rostfritt stål', 'Aluminium', 'Plast'], 'Flaskan klassificeras efter material om den inte är ett vakuumkärl.', [[/rostfri|stainless/i, 'Rostfritt stål'], [/alumin/i, 'Aluminium'], [/plast|tritan/i, 'Plast']])],
    preset: { vacuum: no, mat: 'Rostfritt stål' }, restrictions: ['Material i kontakt med livsmedel: förordning (EG) nr 1935/2004.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'Försäkran om kontakt med livsmedel'],
    resolve: (a) => {
      if (a.vacuum === yes) return out('96170000', 95, ['Flaskan är vakuumisolerad. Vakuumkärl hör till rubrik 9617 oavsett material.', GIR1], [['73239300', 'om flaskan har enkel vägg']])
      const c = a.mat === 'Plast' ? '39249000' : a.mat === 'Aluminium' ? '76151080' : '73239300'
      return out(c, a.mat === 'Rostfritt stål' ? 92 : 80, ['Flaskan saknar vakuumisolering och hör därför inte till rubrik 9617.', `Den är en hushållsartikel av ${a.mat.toLowerCase()} och klassificeras efter materialet.`, GIR1], [['96170000', 'om flaskan är vakuumisolerad']])
    },
  },
  {
    id: 'horlurar', name: 'Trådlösa hörlurar Aura 700', image: 'horlurar', sku: 'HL-5008', family: 'horlurar', category: 'Ljud och bild', material: 'Plast och aluminium', usage: 'Kontor och fritid', origin: 'CN', supplierId: 'S03', weight: 0.26, price: 620,
    description: 'Trådlösa hörlurar med inbyggd mikrofon.', keywords: /hörlur|headphone|headset|earphone/i, hotspots: [{ x: 48, y: 25, label: 'Huvudbygel' }, { x: 32, y: 66, label: 'Slutna kåpor' }, { x: 63, y: 58, label: 'Mjuka kuddar' }],
    questions: [q('main', 'Vad är produktens huvudfunktion?', ['Lyssna på ljud', 'Överföra data'], 'Trådlös överföring kan väcka frågan om rubrik 8517.', [[/hörlur|headphone|musik/i, 'Lyssna på ljud']]), q('mic', 'Finns det en inbyggd mikrofon?', YN, 'Rubrik 8518 omfattar hörlurar både med och utan mikrofon.', [[/mikrofon|headset|microphone/i, yes]])],
    preset: { main: 'Lyssna på ljud', mic: yes }, restrictions: ['CE-märkning enligt radioutrustningsdirektivet krävs. Litiumbatteri påverkar transporten.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'EU-försäkran om överensstämmelse', 'Batteriuppgift (UN 3481)'],
    resolve: (a) => (a.main === 'Överföra data' ? out('85176200', 46, ['Apparater vars huvudfunktion är att överföra data hör till rubrik 8517.'], [['85183000', 'om huvudfunktionen är att återge ljud']], 'Huvudfunktionen är avgörande. Klassificeringen av trådlösa ljudprodukter skiljer sig mellan länder.') : out('85183000', 78, ['Huvudfunktionen är att återge ljud i hörlurar, vilket ger rubrik 8518.', a.mic === yes ? 'Numret omfattar även hörlurar med mikrofon.' : 'Numret omfattar hörlurar utan mikrofon.', 'Den trådlösa anslutningen ändrar inte huvudfunktionen.', GIR1], [['85176200', 'om dataöverföring anses vara huvudfunktionen']])),
  },
  {
    id: 'handskar', name: 'Skyddshandskar Grip Pro', image: 'handskar', sku: 'SH-5009', family: 'handske', category: 'Personlig skyddsutrustning', material: 'Trikå av polyester, nitrilbelagd', usage: 'Bygg och verkstad', origin: 'IN', supplierId: 'S11', weight: 0.07, price: 24,
    description: 'Stickade arbetshandskar med belagd handflata.', keywords: /handsk|glove/i, hotspots: [{ x: 28, y: 38, label: 'Belagd handflata' }, { x: 73, y: 45, label: 'Stickad handrygg' }, { x: 25, y: 74, label: 'Ribbad mudd' }],
    questions: [q('base', 'Vad är handsken gjord av?', ['Stickad trikå', 'Läder', 'Enbart gummi'], 'Grundmaterialet styr kapitlet.', [[/trikå|stickad|knit/i, 'Stickad trikå'], [/läder|skinn|leather/i, 'Läder'], [/engångs|disposable/i, 'Enbart gummi']]), q('coat', 'Vilken beläggning har handsken?', ['Gummi (nitril eller latex)', 'Plast (PU eller PVC)', 'Ingen'], 'Beläggningen avgör KN-numret.', [[/nitril|latex|gummi/i, 'Gummi (nitril eller latex)'], [/\bpu\b|pvc|polyuretan/i, 'Plast (PU eller PVC)']])],
    preset: { base: 'Stickad trikå', coat: 'Gummi (nitril eller latex)' }, restrictions: ['Personlig skyddsutrustning: förordning (EU) 2016/425. CE-märkning krävs.'], docs: ['Handelsfaktura', 'Packlista', 'Transportdokument', 'EU-typintyg för skyddsutrustning'],
    resolve: (a) => {
      if (a.base === 'Läder') return out('42032910', 85, ['Skyddshandskar av läder har ett eget nummer i rubrik 4203.', GIR1], [['61161020', 'om handsken är av trikå med gummibeläggning']])
      if (a.base === 'Enbart gummi') return out('40151900', 72, ['Handskar helt av gummi hör till rubrik 4015.', GIR1], [['61161020', 'om handsken har en stickad grund']])
      if (a.coat === 'Ingen') return out(null, 44, ['Stickade handskar utan beläggning har andra undernummer i rubrik 6116.'], [['61161020', 'om handsken har gummibeläggning']], 'Ange fiber för att fastställa undernumret.')
      const r = a.coat.startsWith('Gummi')
      return out(r ? '61161020' : '61161080', 88, ['Handsken är av trikå och hör till rubrik 6116.', `Beläggningen är av ${r ? 'gummi' : 'plast'}, vilket avgör KN-numret.`, GIR1], [[r ? '61161080' : '61161020', r ? 'om beläggningen är av plast' : 'om beläggningen är av gummi'], ['42032910', 'om handsken är av läder']])
    },
  },
]
export const profile = (id?: string | null) => PROFILES.find((p) => p.id === id)

/** Matchar fri text mot kända produkttyper. Returnerar null när inget passar, hellre än att gissa. */
export function identify(text: string): { profile: Profile; score: number } | null {
  const hits = PROFILES.map((p) => {
    const m = text.match(new RegExp(p.keywords.source, 'gi'))
    return { profile: p, score: m ? Math.max(...m.map((x) => x.length)) : 0 }
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
  return hits[0] ?? null
}
/** Läser ut svar som redan framgår av texten så att bara det okända behöver frågas. */
export function detectAnswers(p: Profile, text: string): Answers {
  const a: Answers = {}
  for (const x of p.questions) for (const [re, v] of x.detect ?? []) if (re.test(text)) { a[x.id] = v; break }
  return a
}
export const missingQuestions = (p: Profile, a: Answers) => p.questions.filter((x) => !a[x.id])

export interface ClassifyContext { direction: 'Import' | 'Export'; origin: string; from: string; to: string }
export interface Classification extends Outcome { hs: string | null; kn: string | null; taric: string | null; tariftext: string; duty: number | null; simulated: boolean; needsHuman: boolean; notes: string[]; sources: { label: string; url?: string }[] }

export function classify(p: Profile, a: Answers, ctx: ClassifyContext, threshold = 80): Classification {
  const o = p.resolve(a)
  const c = o.code ? norm(o.code) : null
  const t = tariff(c)
  // Satsen kan skilja sig mellan TARIC-numren, så den hämtas för det nummer som faktiskt föreslås
  const rated = tariff(t?.taric ?? c)
  const imp = ctx.direction === 'Import' && !isEu(ctx.from)
  const notes: string[] = []
  if (isEu(ctx.from) && isEu(ctx.to)) notes.push('Handel inom EU kräver normalt ingen vanlig import- eller exportdeklaration. Varukoden behövs bland annat för Intrastat.')
  else if (!isEu(ctx.to)) notes.push('Destinationslandet kan ha en egen nationell underindelning efter de sex HS-siffrorna. Kontrollera koden med mottagaren.')
  if (imp && t && !t.taric) notes.push('De två sista TARIC-siffrorna ingår inte i demoutdraget och måste fastställas i Tulltaxan.')
  if (imp && rated && rated.rate.status === 'unverified') notes.push('Tullsatsen är inte kontrollerad mot en officiell källa. Kontrollera aktuell sats i Tulltaxan.')
  else if (imp && rated && rated.duty === null) notes.push('Koden har ingen enkel tullsats i TARIC-filen. Kontrollera aktuell sats i Tulltaxan.')
  if (imp && t) notes.push('Tullen beror även på ursprung, datum, förmåner och eventuella tilläggstullar.')
  return {
    ...o, code: c, hs: c?.slice(0, 6) ?? null, kn: kn8(c) || null, taric: imp ? t?.taric ?? null : null, tariftext: t?.text ?? '', duty: imp ? rated?.duty ?? null : isEu(ctx.from) && isEu(ctx.to) ? 0 : null, simulated: !!t?.simulated,
    needsHuman: !c || o.confidence < threshold || !!o.specialist, notes,
    sources: [
      { label: 'Tullverket, Tulltaxan (sökning på varukod)', url: 'https://tulltaxan.tullverket.se/' }, { label: 'Europeiska kommissionen, TARIC', url: 'https://ec.europa.eu/taxation_customs/dds2/taric/' },
      { label: `Kombinerade nomenklaturen 2026${c ? `, kapitel ${c.slice(0, 2)}` : ''}`, url: 'https://eur-lex.europa.eu/eli/reg_impl/2025/1926/oj' },
    ],
  }
}
