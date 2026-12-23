import { PLANS } from '@/engine/roi'
import { Check, UserPlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PERMISSIONS, ROLES } from '@/data/parties'
import type { NotificationKind, Role } from '@/data/types'
import type { Rules, Settings as S } from '@/data/seed'
import { RATES, type Currency } from '@/lib/format'
import { Avatar } from '@/layout/Shell'
import { useStore } from '@/store/store'
import { Badge, Button, Card, Checkbox, Field, Input, Modal, Notice, Page, Select, Switch, Table, Td, Th } from '@/ui'
import { TARIFF_DATA } from '@/data/tulldata'
import { cls, date, money, num } from '@/lib/format'

const TABS = [['foretag', 'Företagsinformation'], ['anvandare', 'Användare'], ['roller', 'Roller och behörigheter'], ['notiser', 'Notifikationer'], ['regler', 'Automatiseringsregler'], ['ai', 'AI-inställningar'], ['sprak', 'Språk och valuta'], ['kallor', 'Datakällor'], ['abonnemang', 'Abonnemang']] as const
type T = (typeof TABS)[number][0]
export function Settings() {
  const [qs, setQs] = useSearchParams(), tab = (TABS.find(([k]) => k === qs.get('flik'))?.[0] ?? 'foretag') as T, can = useStore((s) => s.can('inställningar'))
  const V: Record<T, () => ReactNode> = { foretag: Company, anvandare: Users, roller: Roles, notiser: Notes, regler: Automation, ai: Ai, sprak: Locale, kallor: Sources, abonnemang: Plan }, View = V[tab]
  return (
    <Page title="Inställningar">
      {!can && <Notice tone="warn" className="mb-4">Din roll kan se men inte ändra inställningar. Byt användare uppe till höger.</Notice>}
      <div className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,820px)]"><nav aria-label="Inställningar" className="min-w-0"><ul className="flex gap-1 overflow-x-auto scroll-thin lg:flex-col">{TABS.map(([k, l]) => <li key={k}><button type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setQs({ flik: k }, { replace: true })} className={cls('h-9 w-full rounded-lg px-3 text-left whitespace-nowrap transition-colors', tab === k ? 'bg-surface font-medium shadow-card ring-1 ring-line' : 'text-ink-2 hover:bg-line-2')}>{l}</button></li>)}</ul></nav><div className="min-w-0"><View /></div></div>
    </Page>
  )
}
function Company() {
  const s = useStore(), [f, setF] = useState(s.settings.company), dirty = JSON.stringify(f) !== JSON.stringify(s.settings.company)
  const L: [keyof S['company'], string][] = [['name', 'Företagsnamn'], ['orgNr', 'Organisationsnummer'], ['eori', 'EORI-nummer'], ['vat', 'Momsregistreringsnummer'], ['address', 'Adress'], ['contact', 'E-post för tullärenden']]
  return <Card title="Företagsinformation" sub="Alla uppgifter är fiktiva"><form onSubmit={(e) => { e.preventDefault(); if (!f.name.trim() || !s.can('inställningar')) return void s.guard('inställningar'); s.updateSettings((x) => ({ ...x, company: f }), 'Företagsinformation'); s.toast('Företagsinformationen är sparad.') }}><div className="grid gap-4 sm:grid-cols-2">{L.map(([k, l]) => <Field key={k} label={l} error={k === 'name' && !f.name.trim() ? 'Ange ett företagsnamn.' : undefined}>{(id) => <Input id={id} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>)}</div><Button type="submit" variant="primary" className="mt-5" disabled={!dirty}>Spara</Button></form></Card>
}
function Users() {
  const s = useStore(), [add, setAdd] = useState(false), [f, setF] = useState({ name: '', email: '', role: 'Logistikansvarig' as Role }), [err, setErr] = useState<Record<string, string>>({})
  const role = (id: string, r: Role) => { const u = s.settings.users.find((x) => x.id === id)!; s.updateSettings((x) => ({ ...x, users: x.users.map((y) => (y.id === id ? { ...y, role: r } : y)) }), `Roll för ${u.name}`, u.role, r) }
  const save = () => {
    const e: Record<string, string> = {}
    if (f.name.trim().split(' ').length < 2) e.name = 'Ange för- och efternamn.'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Ange en giltig e-postadress.'
    setErr(e); if (Object.keys(e).length || !s.guard('inställningar')) return
    s.updateSettings((x) => ({ ...x, users: [...x.users, { id: `U${Date.now()}`, name: f.name.trim(), email: f.email, role: f.role, active: true, initials: f.name.trim().split(' ').map((y) => y[0].toUpperCase()).join('').slice(0, 2) }] }), 'Användare', undefined, f.name); s.toast('Användaren är tillagd. Ingen inbjudan skickas från demon.'); setAdd(false); setF({ name: '', email: '', role: 'Logistikansvarig' })
  }
  return <Card title="Användare" pad={false} action={<Button size="sm" icon={UserPlus} onClick={() => setAdd(true)}>Lägg till användare</Button>}><Table><thead><tr><Th>Namn</Th><Th>Roll</Th><Th>Status</Th><Th><span className="sr-only">Åtgärd</span></Th></tr></thead><tbody>{s.settings.users.map((u) => { const me = u.id === s.userId; return <tr key={u.id}><Td><span className="flex items-center gap-2.5"><Avatar initials={u.initials} /><span><span className="block font-medium">{u.name}{me && ' (du)'}</span><span className="text-xs text-ink-3">{u.email}</span></span></span></Td><Td><Select aria-label={`Roll för ${u.name}`} value={u.role} disabled={me} title={me ? 'Du kan inte ändra din egen roll' : undefined} className="w-44" onChange={(e) => role(u.id, e.target.value as Role)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></Td><Td><Badge tone={u.active ? 'ok' : 'neutral'}>{u.active ? 'Aktiv' : 'Inaktiv'}</Badge></Td><Td>{!me && <Button size="sm" variant="ghost" onClick={() => s.updateSettings((x) => ({ ...x, users: x.users.map((y) => (y.id === u.id ? { ...y, active: !y.active } : y)) }), u.name, u.active ? 'Aktiv' : 'Inaktiv', u.active ? 'Inaktiv' : 'Aktiv')}>{u.active ? 'Inaktivera' : 'Aktivera'}</Button>}</Td></tr> })}</tbody></Table>
    <Modal open={add} onClose={() => setAdd(false)} title="Lägg till användare" footer={<><Button onClick={() => setAdd(false)}>Avbryt</Button><Button variant="primary" onClick={save}>Lägg till</Button></>}><div className="space-y-4"><Field label="Namn" error={err.name}>{(id) => <Input id={id} data-autofocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field><Field label="E-post" error={err.email}>{(id) => <Input id={id} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field><Field label="Roll">{(id) => <Select id={id} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select>}</Field></div></Modal></Card>
}
function Roles() {
  const s = useStore()
  return <Card title="Roller och behörigheter" sub="Gäller direkt. Byt användare uppe till höger för att pröva en roll." pad={false}><Table><thead><tr><Th>Behörighet</Th>{ROLES.map((r) => <Th key={r}>{r}</Th>)}</tr></thead><tbody>{PERMISSIONS.map((p) => <tr key={p.id}><Td className="font-medium">{p.label}</Td>{ROLES.map((r) => <Td key={r}><Checkbox hideLabel label={`${r}: ${p.label}`} disabled={r === 'Administratör'} checked={s.settings.roles[r].includes(p.id)} onChange={(v) => s.updateSettings((x) => ({ ...x, roles: { ...x.roles, [r]: v ? [...x.roles[r], p.id] : x.roles[r].filter((y) => y !== p.id) } }), `${r}: ${p.label}`, v ? 'Nej' : 'Ja', v ? 'Ja' : 'Nej')} /></Td>)}</tr>)}</tbody></Table><p className="border-t border-line px-5 py-3 text-[13px] text-ink-3">Administratören har alltid alla behörigheter så att ingen låser sig ute.</p></Card>
}
const on = (v: boolean) => (v ? 'På' : 'Av')
function Notes() {
  const s = useStore(), T: Record<NotificationKind, string> = { Dokument: 'Kritiska fel och färdiga granskningar', Produkter: 'Saknade och inaktuella varukoder', Regeländringar: 'Ändringar i bevakade kategorier', Integrationer: 'Importer och synkroniseringar', Uppgifter: 'Tilldelade och automatiska uppgifter' }
  return <Card title="Notifikationer" sub="Visas under klockan. Demon skickar ingen e-post."><div className="divide-y divide-line-2">{(Object.keys(T) as NotificationKind[]).map((k) => <Switch key={k} label={k} sub={T[k]} checked={s.settings.notifications[k]} onChange={(v) => s.updateSettings((x) => ({ ...x, notifications: { ...x.notifications, [k]: v } }), `Notifikationer: ${k}`, on(!v), on(v))} />)}</div><Link to="/regelbevakning" className="mt-3 inline-block font-medium text-cobalt-700 hover:underline">Välj regelkategorier i regelbevakningen</Link></Card>
}
function Automation() {
  const s = useStore(), R: [keyof Rules, string, string][] = [['humanReview', 'Kräv bekräftad granskning före godkännande', 'Den som godkänner måste intyga att underlaget är granskat.'], ['criticalBlocks', 'Stoppa försändelser med kritiska fel', 'Försändelsen kan inte godkännas internt förrän felen är hanterade.'], ['missingInfoTask', 'Skapa uppgift när produktdata saknas', 'Körs när registret eller en import analyseras.'], ['regAutoCheck', 'Flagga produkter vid regeländring', 'Berörda produkter och försändelser markeras för ny kontroll.'], ['erpSync', 'Tillåt synkronisering till ERP', 'Bara godkända varukoder kan skickas.']]
  return <Card title="Automatiseringsregler"><div className="divide-y divide-line-2">{R.map(([k, l, d]) => <Switch key={k} label={l} sub={d} checked={s.settings.rules[k]} onChange={(v) => s.updateSettings((x) => ({ ...x, rules: { ...x.rules, [k]: v } }), l, on(!v), on(v))} />)}</div>{(!s.settings.rules.humanReview || !s.settings.rules.criticalBlocks) && <Notice tone="warn" className="mt-3" title="En skyddsregel är avstängd">Det ökar risken att fel når tulldeklarationen. Företaget ansvarar för uppgifterna även när ett system har föreslagit dem.</Notice>}</Card>
}
function Ai() {
  const s = useStore(), a = s.settings.ai, [t, setT] = useState(a.threshold), set = (p: Partial<typeof a>, l: string, b: string, c: string) => s.updateSettings((x) => ({ ...x, ai: { ...x.ai, ...p } }), l, b, c)
  return <div className="space-y-5"><Card title="AI-inställningar"><Field label={`Kräv specialistgranskning under ${t} % säkerhet`} hint="Förslag under gränsen märks Kräver mänsklig bedömning. En högre gräns ger fler manuella granskningar.">{(id) => <input id={id} type="range" min={50} max={99} value={t} disabled={!s.can('inställningar')} onChange={(e) => setT(Number(e.target.value))} onPointerUp={() => t !== a.threshold && set({ threshold: t }, 'Säkerhetsgräns', `${a.threshold} %`, `${t} %`)} onKeyUp={() => t !== a.threshold && set({ threshold: t }, 'Säkerhetsgräns', `${a.threshold} %`, `${t} %`)} className="h-6 w-full max-w-md accent-cobalt-600" />}</Field><div className="mt-3 divide-y divide-line-2 border-t border-line-2"><Switch label="Ställ följdfrågor" sub="Avstängt läge använder vanliga antaganden när uppgifter saknas." checked={a.askQuestions} onChange={(v) => set({ askQuestions: v }, 'Följdfrågor', on(!v), on(v))} /><Switch label="Visa alternativa varukoder" checked={a.showAlternatives} onChange={(v) => set({ showAlternatives: v }, 'Alternativa koder', on(!v), on(v))} /></div></Card><Notice title="Modell i demon">Lokal regelmodell som alltid ger samma svar på samma uppgifter. Säkerhetsnivåerna är satta för hand och inte uppmätta. Inga uppgifter lämnar webbläsaren.</Notice></div>
}
function Locale() {
  const s = useStore()
  return <Card title="Språk och valuta"><div className="grid gap-4 sm:grid-cols-2"><Field label="Visningsvaluta" hint={`Fasta demokurser: 1 EUR = ${RATES.EUR} kr, 1 USD = ${String(RATES.USD).replace('.', ',')} kr. Exempel: ${money(10_000)}.`}>{(id) => <Select id={id} value={s.settings.currency} disabled={!s.can('inställningar')} onChange={(e) => { const c = e.target.value as Currency; s.updateSettings((x) => ({ ...x, currency: c }), 'Visningsvaluta', s.settings.currency, c); s.toast(`Belopp visas nu i ${c}.`) }}><option>SEK</option><option>EUR</option><option>USD</option></Select>}</Field><Field label="Språk i gränssnittet" hint="Demon finns bara på svenska.">{(id) => <Select id={id} disabled><option>Svenska</option></Select>}</Field></div></Card>
}
function Sources() {
  const s = useStore(), taric = TARIFF_DATA.source, L: [string, string, string, string][] = [['kn', 'Kombinerade nomenklaturen 2026', 'Lokalt demoutdrag med de koder som registret använder. Texterna är förkortade.', 'Används'], ['taric', 'TARIC, Europeiska kommissionen', taric ? `${taric.file}${taric.fileDate ? `, sparad ${date(taric.fileDate)}` : ''}, inläst ${date(taric.imported)}` : 'Tullsatser med rättsakt och datum. Filen är inte inläst ännu.', taric ? 'Används' : 'Inte inläst'], ['a2m', 'Access2Markets', 'Exportvillkor utanför EU', 'Kräver konfigurering'], ['sanktioner', 'Sanktionslistor', 'Påhittat utfall i demon', 'Simulerad']]
  return <Card title="Datakällor" pad={false}><Table><thead><tr><Th>Källa</Th><Th>Innehåll i demon</Th><Th>Status</Th></tr></thead><tbody>{L.map(([k, n, d, st]) => <tr key={k}><Td className="font-medium">{n}</Td><Td className="text-ink-2">{d}</Td><Td><Badge tone={st === 'Används' ? 'ok' : 'neutral'}>{st}</Badge></Td></tr>)}</tbody></Table><div className="border-t border-line p-5"><Notice tone="warn">{taric ? 'Satser märkta Från TARIC är hämtade ur filen ovan. Övriga är inte verifierade.' : 'Inga tullsatser är verifierade. De kommer från demons eget utdrag och ska kontrolleras i Tulltaxan.'} KN 2027 börjar gälla 1 januari 2027.</Notice><p className="mt-3"><Link to="/integrationer" className="font-medium text-cobalt-700 hover:underline">Se vad en riktig anslutning kräver</Link></p><p className="sr-only">{Object.values(s.settings.sources).filter(Boolean).length} källor aktiva</p></div></Card>
}
const planName = (id: S['plan']) => PLANS.find((p) => p.id === id)!.name
function Plan() {
  const s = useStore()
  return <Card title="Abonnemang" sub="Priserna är illustrativa antaganden för affärsidén. Kalkylens grundfall räknar med Business."><ul className="divide-y divide-line-2">{PLANS.map((p) => { const cur = s.settings.plan === p.id; return <li key={p.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"><div><p className="flex items-center gap-2 font-semibold">{p.name}{cur && <Badge tone="info">Nuvarande</Badge>}</p><p className="tnum text-ink-2">{num(p.fee)} kr per månad</p><ul className="mt-2 space-y-1 text-[13px] text-ink-2">{p.features.map((x) => <li key={x} className="flex items-center gap-2"><Check size={14} className="text-ok" aria-hidden />{x}</li>)}</ul></div>{!cur && <Button size="sm" onClick={() => { if (s.can('inställningar')) s.toast(`Abonnemanget är ändrat till ${p.name} (simulerat).`); s.updateSettings((x) => ({ ...x, plan: p.id }), 'Abonnemang', planName(s.settings.plan), p.name) }}>Byt till {p.name}</Button>}</li> })}</ul></Card>
}

