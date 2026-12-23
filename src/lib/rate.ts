import { tariff } from '@/data/nomenclature'
import { TARIFF_DATA, type Rate } from '@/data/tulldata'
import { duty } from './format'

export const RATE_LABEL: Record<Rate['status'], [string, 'ok' | 'warn' | 'neutral']> = { official: ['Från TARIC', 'ok'], varies: ['Beror på TARIC-nummer', 'warn'], missing: ['Saknas i TARIC-filen', 'warn'], unverified: ['Sats ej verifierad', 'warn'], simulated: ['Påhittad kod', 'neutral'] }
/** Källan i en rad, för export och PDF. */
export const rateLabel = (c?: string | null) => { const r = tariff(c)?.rate, s = TARIFF_DATA.source; return s && (r?.status === 'official' || r?.status === 'varies') ? `${s.name}, ${s.fileDate ? `filen sparad ${s.fileDate}` : `inläst ${s.imported}`}` : RATE_LABEL[r?.status ?? 'unverified'][0] }
/** Satsen som text. En sats som inte är en ren procentsats skrivs som den står i källan. */
export const rateText = (c?: string | null) => { const t = tariff(c), r = t?.rate; return r && (r.status === 'official' || r.status === 'varies') ? r.text : duty(t?.duty) }
/** En mening om hur många av varornas tullsatser som är kontrollerade. */
export const rateNote = (xs: { code: string | null }[]) => { const n = xs.filter((p) => p.code && tariff(p.code)?.rate.status === 'official').length; return n === xs.length ? 'Alla satser kommer från TARIC.' : `${n} av ${xs.length} satser är verifierade mot TARIC.` }
