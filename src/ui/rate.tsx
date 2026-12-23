import { Check, ExternalLink, TriangleAlert } from 'lucide-react'
import { norm, tariff } from '@/data/nomenclature'
import { codeExists, originMeasures, TARIFF_DATA } from '@/data/tulldata'
import { code as fmt, date } from '@/lib/format'
import { RATE_LABEL } from '@/lib/rate'
import { Badge } from '.'

export const RateBadge = ({ c }: { c?: string | null }) => { const t = tariff(c); if (!t) return <Badge tone="warn" icon={TriangleAlert}>Sats ej verifierad</Badge>; const [l, tone] = RATE_LABEL[t.rate.status]; return <Badge tone={tone} icon={tone === 'ok' ? Check : tone === 'warn' ? TriangleAlert : undefined}>{l}</Badge> }

/** Varifrån tullsatsen kommer, vilket datum den gäller och vad som inte är kontrollerat. */
export function RateSource({ c, origin }: { c: string; origin?: string | null }) {
  const t = tariff(c), r = t?.rate, s = TARIFF_DATA.source, n = norm(c), extra = !t || r?.status === 'simulated' ? [] : originMeasures(n, origin ?? null), exists = codeExists(n)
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
      {extra.length > 0 && <ul className="mt-1 space-y-0.5">{extra.map((x) => <li key={x.type}><span className="font-medium text-ink">{x.label} för ursprungslandet:</span> {x.text}{x.codes.length > 0 && `, gäller ${x.codes.map((q) => fmt(q)).join(', ')}`}. {x.legal && `Rättsakt ${x.legal}.`}</li>)}</ul>}
      {s && t && r?.status !== 'simulated' && <p className="text-ink-3">Förmåner för landgrupper, till exempel GSP, visas inte.</p>}
    </div>
  )
}
