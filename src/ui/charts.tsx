import type { ReactNode } from 'react'
import { Table2, ChartNoAxesColumn } from 'lucide-react'
import { useId, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, IconButton, Table, Td, Th } from '.'
import { cls, num } from '@/lib/format'

/** Kategorisk palett i fast ordning, kontrollerad för färgseende och kontrast mot vitt. */
export const SERIES = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
const axis = { fontSize: 12, fill: 'var(--color-ink-3)' }
type Datum = Record<string, string | number>
export interface Series { key: string; label: string; color?: string }

function Tip({ active, payload, label, unit, fmt }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: Datum; dataKey?: string }[]; label?: string | number; unit?: string; fmt: (n: number) => string }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-pop"><p className="mb-1 font-medium">{label}</p>{payload.map((x, i) => <p key={i} className="flex items-center gap-2 text-ink-2"><span className="size-2 rounded-sm" style={{ background: x.color }} />{x.name}<span className="tnum ml-auto pl-3 font-medium text-ink">{fmt(Number(x.value))}{unit ? ` ${unit}` : ''}</span></p>)}</div>
}
/** Diagramkort med teckenförklaring, verktygstips och tabellvy som alternativ. */
export function ChartCard({ title, sub, data, x, series, kind, unit, height = 220, fmt = num, className, action, onPick, target }: { title: string; sub?: string; data: Datum[]; x: string; series: Series[]; kind: 'line' | 'area' | 'bar' | 'hbar'; unit?: string; height?: number; fmt?: (n: number) => string; className?: string; action?: ReactNode; onPick?: (d: Datum) => void; target?: string }) {
  const [table, setTable] = useState(false), gid = useId().replace(/:/g, '')
  const cs = series.map((s, i) => ({ ...s, color: s.color ?? SERIES[i] }))
  const tip = <Tooltip content={<Tip unit={unit} fmt={fmt} />} cursor={kind === 'bar' || kind === 'hbar' ? { fill: 'var(--color-cobalt-50)' } : { stroke: 'var(--color-ink-3)', strokeWidth: 1 }} isAnimationActive={false} />
  const grid = <CartesianGrid vertical={kind === 'hbar'} horizontal={kind !== 'hbar'} stroke="var(--color-line-2)" />
  const margin = { top: 8, right: kind === 'hbar' ? 44 : 8, bottom: 0, left: kind === 'hbar' ? 0 : -4 }
  const pick = onPick ? (d: { payload?: Datum }) => d.payload && onPick(d.payload) : undefined
  const xa = <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} minTickGap={24} />
  const ya = <YAxis tick={axis} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => fmt(v)} />
  return (
    <Card title={title} sub={sub} className={className} action={<div className="flex items-center gap-1">{action}<IconButton label={table ? `Visa ${title} som diagram` : `Visa ${title} som tabell`} icon={table ? ChartNoAxesColumn : Table2} onClick={() => setTable(!table)} /></div>}>
      {cs.length > 1 && !table && <div className="mb-2 flex flex-wrap gap-4 text-[13px] text-ink-2">{cs.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}</div>}
      {table ? (
        <div className="overflow-y-auto scroll-thin" style={{ maxHeight: height }}><Table><thead><tr><Th>{target ?? 'Period'}</Th>{cs.map((s) => <Th key={s.key} right>{s.label}{unit ? ` (${unit})` : ''}</Th>)}</tr></thead><tbody>{data.map((d, i) => <tr key={i}><Td className="h-9">{d[x]}</Td>{cs.map((s) => <Td key={s.key} right className="h-9">{fmt(Number(d[s.key]))}</Td>)}</tr>)}</tbody></Table></div>
      ) : (
        <div style={{ height }} role="img" aria-label={`Diagram: ${title}. Tabellvy finns via knappen uppe till höger.`} className={cls(onPick && '[&_.recharts-bar-rectangle]:cursor-pointer')}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'line' ? <LineChart data={data} margin={margin}>{grid}{xa}{ya}{tip}{cs.map((s) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: 'var(--color-surface)', strokeWidth: 2 }} type="monotone" animationDuration={500} />)}</LineChart>
              : kind === 'area' ? <AreaChart data={data} margin={margin}><defs>{cs.map((s) => <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity="var(--area-a)" /><stop offset="1" stopColor={s.color} stopOpacity="var(--area-b)" /></linearGradient>)}</defs>{grid}{xa}{ya}{tip}{cs.map((s) => <Area key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} fill={`url(#${gid}-${s.key})`} fillOpacity={1} dot={false} activeDot={{ r: 4, stroke: 'var(--color-surface)', strokeWidth: 2 }} type="monotone" animationDuration={500} />)}</AreaChart>
                : kind === 'bar' ? <BarChart data={data} margin={margin} barGap={2}>{grid}{xa}{ya}{tip}{cs.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={500} onClick={pick as never} />)}</BarChart>
                  : <BarChart data={data} layout="vertical" margin={margin}>{grid}<XAxis type="number" hide /><YAxis type="category" dataKey={x} tick={{ ...axis, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} width={138} />{tip}{cs.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 4, 4, 0]} maxBarSize={18} animationDuration={500} onClick={pick as never}>{data.map((_, i) => <Cell key={i} />)}<LabelList dataKey={s.key} position="right" formatter={((v: number) => `${fmt(Number(v))}${unit === '%' ? ' %' : ''}`) as never} style={{ fontSize: 12, fill: 'var(--color-ink-2)' }} /></Bar>)}</BarChart>}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
export const Spark = ({ values, label }: { values: number[]; label: string }) => {
  const max = Math.max(...values), min = Math.min(...values), w = 84, h = 26
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - min) / (max - min || 1)) * (h - 4)}`).join(' ')
  return <svg width={w} height={h} role="img" aria-label={label} className="overflow-visible"><polyline points={pts} fill="none" stroke="var(--chart-1)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>
}
