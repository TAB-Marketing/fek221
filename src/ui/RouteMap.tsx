import { geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import atlas from 'world-atlas/land-110m.json'
import { COUNTRIES } from '@/data/nomenclature'
import type { Mode } from '@/data/types'

type P = [number, number]
/** Förenklade brytpunkter till sjöss, så att linjen inte går över land. Inte faktisk navigering. */
const NORTH_SEA: P[] = [[-9.5, 37], [-9.8, 43.6], [-5.5, 48.6], [1.2, 50.8], [4, 54], [8, 57.6]]
const SUEZ: P[] = [[43.3, 12.5], [38, 20], [32.6, 29.8], [32.2, 31.4], [20, 35], [11, 37.6], [-5.6, 36]]
const ASIA: Record<string, P[]> = { CN: [[123, 28], [117.5, 21.5]], TW: [[118, 20.5]], JP: [[136, 32], [122, 21]], VN: [[107.8, 9.5]] }
const MALACCA: P[] = [[110, 8], [104.8, 1.3], [97, 5.8], [80.5, 5.2], [60, 10]]
export function seaPath(from: string, to: string): P[] {
  const far = COUNTRIES[from]?.lon > 55 ? from : COUNTRIES[to]?.lon > 55 ? to : null
  let mid: P[]
  if (far) mid = [...(ASIA[far] ? [...ASIA[far], ...MALACCA] : far === 'BD' ? [[89, 17], [80.8, 5.2], [60, 10]] as P[] : [[66, 15]] as P[]), ...SUEZ, ...NORTH_SEA]
  else mid = [[-65, 41], [-40, 49], [-12, 58], [0, 59.5], [7.5, 58]] // Nordatlanten
  return far ? (far === from ? mid : [...mid].reverse()) : from === 'US' ? mid : [...mid].reverse()
}
const land = feature(atlas as unknown as Topology<{ land: GeometryCollection }>, 'land' in atlas.objects ? (atlas.objects.land as unknown as GeometryCollection) : (undefined as never)) as GeoPermissibleObjects

export default function RouteMap({ from, to, fromPlace, toPlace, mode, progress }: { from: string; to: string; fromPlace: string; toPlace: string; mode: Mode; progress: number }) {
  const w = 720, h = 330, a = COUNTRIES[from], b = COUNTRIES[to]
  const A: P = [a.lon, a.lat], B: P = [b.lon, b.lat]
  const pts: P[] = mode === 'Sjöfrakt' ? [A, ...seaPath(from, to), B] : [A, B]
  const line = { type: 'LineString' as const, coordinates: pts }
  const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1])
  const pad = Math.max(5, (Math.max(...lons) - Math.min(...lons)) * 0.07)
  const frame = { type: 'MultiPoint' as const, coordinates: [[Math.min(...lons) - pad, Math.min(...lats) - pad * 0.7], [Math.max(...lons) + pad, Math.min(72, Math.max(...lats) + pad * 0.7)]] }
  const proj = geoNaturalEarth1().rotate([-(Math.min(...lons) + Math.max(...lons)) / 2, 0]).fitExtent([[24, 24], [w - 24, h - 24]], frame), path = geoPath(proj)
  const d = path(line) ?? ''
  const pin = (p: P, label: string, other: P) => { const [x, y] = proj(p)!, left = x > proj(other)![0]; return <g><circle cx={x} cy={y} r={6} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={2.5} /><text x={Math.min(w - 8, Math.max(8, x + (left ? 0 : 0)))} y={y > h - 40 ? y - 14 : y + 22} textAnchor={x > w - 90 ? 'end' : x < 90 ? 'start' : 'middle'} fontSize={13} fontWeight={600} fill="#101828" stroke="#fff" strokeWidth={4} paintOrder="stroke">{label}</text></g> }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Förenklad rutt från ${fromPlace} till ${toPlace} med ${mode.toLowerCase()}. ${Math.round(progress * 100)} procent av sträckan.`} className="block w-full rounded-lg border border-line bg-[var(--map-sea)]">
      <path d={path(land) ?? ''} fill="var(--map-land)" stroke="var(--map-shore)" strokeWidth={0.7} />
      <path d={d} fill="none" stroke="var(--map-route)" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />
      {progress > 0 && <path d={d} pathLength={1} fill="none" stroke="var(--color-cobalt-600)" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${progress} 1`} />}
      {pin(A, fromPlace, B)}{pin(B, toPlace, A)}
    </svg>
  )
}
