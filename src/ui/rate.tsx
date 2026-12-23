import { Check, ExternalLink, TriangleAlert } from 'lucide-react'
import { country, isEu, norm, tariff } from '@/data/nomenclature'
import { codeExists, originMeasures, preferences, TARIFF_DATA, type Preference } from '@/data/tulldata'
import { code as fmt, date } from '@/lib/format'
import { RATE_LABEL } from '@/lib/rate'
import { Badge } from '.'

export const RateBadge = ({ c }: { c?: string | null }) => { const t = tariff(c); if (!t) return <Badge tone="warn" icon={TriangleAlert}>Sats ej verifierad</Badge>; const [l, tone] = RATE_LABEL[t.rate.status]; return <Badge tone={tone} icon={tone === 'ok' ? Check : tone === 'warn' ? TriangleAlert : undefined}>{l}</Badge> }

/** En förmån som kan gälla. Texten säger alltid vad som krävs, eftersom ClearPort inte vet om varan uppfyller ursprungsreglerna. */
const Possible = ({ p, land, usual }: { p: Preference; land: string; usual: string | null }) => (
  <li><span className="font-medium text-ink">{p.lower ? 'Lägre tull möjlig' : 'Förmånssats'} för {land}: <span className="tnum">{p.text}</span></span>{usual && ` i stället för ${usual}`}.
    {p.codes.length > 0 && ` Finns för ${p.codes.map((q) => fmt(q)).join(', ')}.`} {p.type === '106' ? 'Tullunionen. Kräver normalt varucertifikat A.TR.' : `${p.name ? `${p.name}. ` : ''}Kräver normalt ursprungsbevis och att varan uppfyller ursprungsreglerna.`}
    {' '}Rättsakt {p.legal}{p.end && `, gäller till ${date(p.end)}`}.</li>
)

/** Varifrån tullsatsen kommer, vilket datum den gäller och vad som inte är kontrollerat. */
export function RateSource({ c, origin }: { c: string; origin?: string | null }) {
  const t = tariff(c), r = t?.rate, s = TARIFF_DATA.source, n = norm(c), extra = !t || r?.status === 'simulated' ? [] : originMeasures(n, origin ?? null), exists = codeExists(n)
  const pref = !t || r?.status === 'simulated' ? { possible: [], excluded: [] } : preferences(n, origin ?? null), useful = pref.possible.filter((p) => p.lower !== false), land = country(origin), free = r?.status === 'official' && r.duty === 0
  const day = s && (s.fileDate ? `filen sparad ${date(s.fileDate)}` : `inläst ${date(s.imported)}`)
  return (
    <div className="text-[13px] text-ink-2" data-testid="tullkalla">
      <p>{!t ? 'Koden ingår inte i demons utdrag, så ingen tullsats visas.'
        : r?.status === 'simulated' ? 'Koden och satsen är påhittade för demons regelscenario.'
        : !s || !r || r.status === 'unverified' ? 'Tullsatsen kommer från demons eget kodutdrag. Den är inte kontrollerad mot någon officiell källa.'
        : r.status === 'official' ? `Tull mot länder utan avtal. Källa: ${s.name}, ${day}. Rättsakt ${r.legal || 'anges inte'}. Gäller från ${date(r.start)}${r.end ? ` till ${date(r.end)}` : ''}.`
        : r.status === 'varies' ? `Satsen skiljer sig mellan TARIC-numren under koden. Källa: ${s.name}, ${day}.`
        : `Koden har ingen vanlig tullsats i ${s.name}, ${day}. Den kan ha upphört.`}
        {' '}<a href="https://tulltaxan.tullverket.se/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cobalt-700 hover:underline">Kontrollera i Tulltaxan<ExternalLink size={13} aria-hidden /></a></p>
      {exists !== null && r?.status !== 'simulated' && <p className={exists ? '' : 'text-warn'}>{exists ? `${fmt(c)} finns i den officiella nomenklaturen.` : `${fmt(c)} finns inte i den officiella nomenklaturen för demons datum.`}</p>}
      {s?.areas && origin && !isEu(origin) && !free && (r?.status === 'official' || r?.status === 'varies') && <ul className="mt-1 space-y-0.5" data-testid="formaner">
        {useful.map((p) => <Possible key={`${p.type}${p.name}`} p={p} land={land} usual={r.status === 'official' ? r.text : null} />)}
        {pref.excluded.map((x) => <li key={x}>{land} är undantaget från {x} för den här varan.</li>)}
        {!useful.length && !pref.excluded.length && <li>Ingen förmånstull för {land} finns i TARIC-filerna.</li>}
      </ul>}
      {extra.length > 0 && <ul className="mt-1 space-y-0.5">{extra.map((x) => <li key={x.type}><span className="font-medium text-ink">{x.label} för ursprungslandet:</span> {x.text}{x.codes.length > 0 && `, gäller ${x.codes.map((q) => fmt(q)).join(', ')}`}. {x.legal && `Rättsakt ${x.legal}.`}</li>)}</ul>}
      {s && t && r?.status !== 'simulated' && <p className="text-ink-3">{useful.length > 0 && !free && 'Kalkylen räknar med den vanliga tullen. '}{s.areas ? 'Tullkvoter och tullbefrielser visas inte.' : 'Förmåner för landgrupper, till exempel GSP, visas inte.'}</p>}
    </div>
  )
}
