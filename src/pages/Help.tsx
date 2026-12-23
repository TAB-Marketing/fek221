import { ChevronDown, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '@/store/store'
import { Button, Card, Empty, Page, SearchInput, Table, Td, Th } from '@/ui'

const FAQ: { q: string; a: string; to?: string; cta?: string }[] = [
  { q: 'Vad är verkligt och vad är simulerat i demon?', a: 'Dokumentjämförelsen, regelkontrollen av registret, filimporten, exporten och kalkylen räknar på riktigt. Bildigenkänningen, ERP-anslutningarna, de flesta regeländringar och all historik är simulerade. Företag, personer och försändelser är påhittade.' },
  { q: 'Kan jag lita på varukoderna?', a: 'De är beslutsstöd. Koderna följer strukturen i KN 2026 men utdraget är litet. Varje tullsats är märkt med om den kommer från TARIC eller är ej verifierad. Står det att lägre tull är möjlig krävs normalt ursprungsbevis, och kalkylen räknar ändå med den vanliga tullen. Kontrollera alltid i Tulltaxan. Den som vill ha ett bindande svar kan ansöka om bindande klassificeringsbesked hos Tullverket.' },
  { q: 'Vad är skillnaden mellan HS, KN och TARIC?', a: 'HS har sex siffror och används i stora delar av världen. KN lägger till två siffror för EU, åtta totalt, och används vid export och i statistiken. TARIC har tio siffror och används normalt vid import till EU.' },
  { q: 'Kan jag granska egna dokument?', a: 'Ja. Välj Egna dokument i dokumentgranskningen och ladda upp PDF, text eller bild. Text läses i webbläsaren. Bilder och inskannade filer har ingen texttolkning i demon, så där fyller du i uppgifterna själv.', to: '/dokument?forsandelse=EGEN', cta: 'Granska egna dokument' },
  { q: 'Skickas mina filer någonstans?', a: 'Nej. Filer och ändringar sparas bara i den här webbläsaren. De försvinner när du återställer demon eller rensar webbläsarens data.' },
  { q: 'Kan jag boka frakt i ClearPort?', a: 'I demon är bokningen simulerad. Den hämtar vikt, kollin, varor och parter från de granskade dokumenten, men inget skickas till någon transportör. En riktig bokning kräver avtal och API-nycklar hos transportören eller en samlingstjänst. Bokningen finns under fliken Frakt på varje försändelse.', to: '/forsandelser', cta: 'Öppna försändelser' },
  { q: 'Vad betyder Godkänd internt?', a: 'Att en behörig person i företaget har granskat och godkänt. Det är inte ett beslut från Tullverket och ersätter inte tulldeklarationen.' },
  { q: 'Behövs en deklaration vid handel inom EU?', a: 'Normalt inte någon vanlig import- eller exportdeklaration. Varukoden kan ändå behövas, till exempel för Intrastat. Punktskattepliktiga varor och vissa andra varor har egna regler.' },
  { q: 'Varför hittas ingen kod för min produkt?', a: 'Demon täcker ett begränsat antal varugrupper. När underlaget inte räcker visas ingen kod alls i stället för en gissning.' },
]
const TERMS = [['Varukod', 'Sifferkod som avgör tullsats, restriktioner och statistik.'], ['Ursprungsland', 'Där varan är tillverkad. Kan vara ett annat land än avsändarlandet.'], ['EORI', 'Registreringsnummer som krävs för den som deklarerar varor i EU.'], ['FOB', 'Säljaren levererar varan ombord på fartyget i lastningshamnen. Köparen betalar sjöfrakten.'], ['Konossement', 'Transportdokument vid sjöfrakt. Kallas även bill of lading.'], ['CMR', 'Fraktsedel vid internationell vägtransport.'], ['BKB', 'Bindande klassificeringsbesked från tullmyndigheten.']]
export function Help() {
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(FAQ[0].q), list = FAQ.filter((x) => `${x.q} ${x.a}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Page title="Hjälpcenter" actions={<><Button onClick={() => useStore.setState({ assistantOpen: true })}>Fråga assistenten</Button><Button variant="primary" icon={Play} onClick={() => useStore.setState({ demo: { ...useStore.getState().demo, open: true } })}>Starta produktdemo</Button></>}>
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <Card title="Vanliga frågor" pad={false}><div className="px-5 pb-3"><SearchInput value={q} onChange={setQ} placeholder="Sök i hjälpen" /></div><ul className="divide-y divide-line-2 border-t border-line">{list.map((x) => <li key={x.q}><button type="button" aria-expanded={open === x.q} onClick={() => setOpen(open === x.q ? null : x.q)} className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left font-medium hover:bg-canvas">{x.q}<ChevronDown size={16} className={`shrink-0 text-ink-3 transition-transform ${open === x.q ? 'rotate-180' : ''}`} aria-hidden /></button>{open === x.q && <div className="max-w-[75ch] px-5 pb-4 text-ink-2"><p>{x.a}</p>{x.to && <Link to={x.to} className="mt-2 inline-block font-medium text-cobalt-700 hover:underline">{x.cta}</Link>}</div>}</li>)}</ul>{!list.length && <Empty title="Inga frågor matchar" />}</Card>
        <div className="space-y-5"><Card title="Ordlista" pad={false}><dl className="divide-y divide-line-2 border-t border-line">{TERMS.map(([k, v]) => <div key={k} className="px-5 py-2.5"><dt className="font-medium">{k}</dt><dd className="text-[13px] text-ink-2">{v}</dd></div>)}</dl></Card><Card title="Tangentbord" pad={false}><Table><thead><tr><Th>Tangent</Th><Th>Gör</Th></tr></thead><tbody>{[['Ctrl eller Cmd + K', 'Öppna sökningen'], ['Högerpil', 'Nästa steg i presentationsläget'], ['Escape', 'Stäng fönster eller avsluta presentationsläget']].map(([k, v]) => <tr key={k}><Td className="font-medium">{k}</Td><Td>{v}</Td></tr>)}</tbody></Table></Card></div>
      </div>
    </Page>
  )
}
