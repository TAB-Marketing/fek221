import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, CircleAlert, Info, Search, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProductStatus, Risk, ShipmentStatus } from '@/data/types'
import { cls } from '@/lib/format'

export function Button({ variant = 'secondary', size = 'md', icon: Icon, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'; size?: 'sm' | 'md'; icon?: LucideIcon }) {
  return (
    <button type="button" {...p} className={cls('inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-45', size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5',
      variant === 'primary' && 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-hover', variant === 'accent' && 'bg-cobalt-600 text-on-accent hover:bg-cobalt-500',
      variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-canvas active:bg-line-2', variant === 'ghost' && 'text-ink-2 hover:bg-line-2 hover:text-ink', variant === 'danger' && 'border border-err/25 bg-surface text-err hover:bg-err-bg', className)}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.9} aria-hidden />}{children}
    </button>
  )
}
export function IconButton({ label, icon: Icon, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cls('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-line-2 hover:text-ink disabled:opacity-40', className)}><Icon size={17} strokeWidth={1.9} aria-hidden /></button>
}
export function Card({ title, action, children, className, pad = true, sub }: { title?: ReactNode; sub?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cls('cp-card min-w-0 rounded-card border border-line bg-surface shadow-card', className)}>
      {title && <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 pt-3.5 pb-1"><div className="min-w-0 flex-1 basis-44"><h2 className="text-[15px] font-semibold">{title}</h2>{sub && <p className="text-[13px] text-ink-3">{sub}</p>}</div>{action}</header>}
      <div className={pad ? (title ? 'px-5 pt-2 pb-5' : 'p-5') : title ? 'pt-2' : ''}>{children}</div>
    </section>
  )
}
export function Page({ title, sub, actions, children, crumb }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; crumb?: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1480px] animate-fade px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      {crumb}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">{title}</h1>{sub && <p className="mt-0.5 max-w-[75ch] text-ink-2">{sub}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}
export type Tone = 'neutral' | 'ok' | 'warn' | 'err' | 'info' | 'navy'
const TONE: Record<Tone, string> = { neutral: 'bg-line-2 text-ink-2', ok: 'bg-ok-bg text-ok', warn: 'bg-warn-bg text-warn', err: 'bg-err-bg text-err', info: 'bg-cobalt-50 text-cobalt-700', navy: 'bg-navy-900 text-white' }
export function Badge({ tone = 'neutral', children, icon: Icon, className, title }: { tone?: Tone; children: ReactNode; icon?: LucideIcon; className?: string; title?: string }) {
  return <span title={title} className={cls('inline-flex h-[22px] max-w-full items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap', TONE[tone], className)}>{Icon && <Icon size={12} strokeWidth={2.2} aria-hidden />}<span className="truncate">{children}</span></span>
}
export const productTone: Record<ProductStatus, Tone> = { Verifierad: 'ok', 'Behöver granskas': 'info', 'Saknar varukod': 'err', 'Inaktuell varukod': 'warn', 'Möjlig felklassificering': 'warn', 'Väntar på komplettering': 'neutral' }
export const shipTone: Record<ShipmentStatus, Tone> = { Utkast: 'neutral', 'Väntar på dokument': 'warn', 'Pågående granskning': 'info', 'Kräver åtgärd': 'err', 'Klar för intern granskning': 'ok', 'Godkänd internt': 'ok', 'Under transport': 'info', Levererad: 'neutral' }
export const ProductBadge = ({ s }: { s: ProductStatus }) => <Badge tone={productTone[s]} icon={s === 'Verifierad' ? Check : s === 'Saknar varukod' ? CircleAlert : productTone[s] === 'warn' ? TriangleAlert : undefined}>{s}</Badge>
export const ShipBadge = ({ s }: { s: ShipmentStatus }) => <Badge tone={shipTone[s]} icon={s === 'Kräver åtgärd' ? CircleAlert : s === 'Godkänd internt' ? Check : undefined}>{s}</Badge>
export const RiskBadge = ({ r }: { r: Risk }) => <Badge tone={r === 'Hög' ? 'err' : r === 'Medel' ? 'warn' : 'neutral'}>{r} risk</Badge>

const inputCls = 'h-9 w-full rounded-lg border border-line bg-surface px-3 text-ink transition-colors placeholder:text-ink-3 hover:border-ink-3/50 focus:border-cobalt-600 focus:outline-2 focus:outline-offset-0 focus:outline-cobalt-200 disabled:bg-canvas disabled:text-ink-3'
export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return <div className={cls('min-w-0', className)}><label htmlFor={id} className="mb-1 block text-[13px] font-medium text-ink-2">{label}</label>{children(id)}{error ? <p role="alert" className="mt-1 text-xs text-err">{error}</p> : hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}</div>
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cls(inputCls, className)} />
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cls(inputCls, 'h-auto min-h-20 py-2', className)} />
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <span className={cls('relative block', className)}><select {...p} className={cls(inputCls, 'appearance-none pr-8')}>{children}</select><ChevronDown size={15} className="pointer-events-none absolute top-2.5 right-2.5 text-ink-3" aria-hidden /></span>
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return <div className={cls('relative', className)}><Search size={15} className="absolute top-2.5 left-2.5 text-ink-3" aria-hidden /><input type="search" aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls(inputCls, 'pl-8')} /></div>
}
export function Checkbox({ checked, onChange, label, indeterminate, hideLabel, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; indeterminate?: boolean; hideLabel?: boolean; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate }, [indeterminate])
  return <label className={cls('inline-flex min-h-6 items-center gap-2', hideLabel && 'min-w-6 justify-center')}><input ref={ref} type="checkbox" disabled={disabled} checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={hideLabel ? label : undefined} className="size-4 shrink-0 accent-cobalt-600" />{!hideLabel && <span>{label}</span>}</label>
}
export function Switch({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div><p className="font-medium">{label}</p>{sub && <p className="text-[13px] text-ink-3">{sub}</p>}</div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={cls('relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors', checked ? 'bg-cobalt-600' : 'bg-[#98a2b3]')}><span className={cls('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-4')} /></button>
    </div>
  )
}
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-5 overflow-x-auto border-b border-line scroll-thin">
      {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={cls('-mb-px flex h-10 items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors', value === t.id ? 'border-cobalt-600 font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink')}>{t.label}{!!t.count && <span className="tnum rounded bg-line-2 px-1.5 text-xs text-ink-2">{t.count}</span>}</button>)}
    </div>
  )
}
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-line bg-canvas p-0.5">{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={cls('h-7 rounded-md px-2.5 text-[13px] font-medium transition-colors', value === o.id ? 'bg-surface text-ink shadow-card ring-1 ring-line' : 'text-ink-2 hover:text-ink')}>{o.label}</button>)}</div>
}

function useDialog(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(close)
  cb.current = close
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const sel = 'button:not(:disabled),a[href],input:not(:disabled),select,textarea,[tabindex="0"]'
    if (!ref.current?.contains(document.activeElement)) (ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current)?.focus()
    const key = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role="dialog"][aria-modal="true"]')
      if (all[all.length - 1] !== ref.current) return
      if (e.key === 'Escape') { e.stopPropagation(); cb.current() }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>(sel)].filter((x) => x.offsetParent)
        if (!f.length) return
        if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === ref.current)) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); prev?.focus?.() }
  }, [open])
  return ref
}
export function Modal({ open, onClose, title, sub, children, footer, wide }: { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; footer?: ReactNode; wide?: boolean | 'xl' }) {
  const ref = useDialog(open, onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/40 p-0 animate-fade sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={cls('flex max-h-[92dvh] w-full animate-rise flex-col rounded-t-xl bg-surface shadow-pop outline-none sm:rounded-xl', wide === 'xl' ? 'max-w-5xl' : wide ? 'max-w-3xl' : 'max-w-lg')}>
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5"><div><h2 className="text-base font-semibold">{title}</h2>{sub && <p className="text-[13px] text-ink-3">{sub}</p>}</div><IconButton label="Stäng" icon={X} onClick={onClose} /></header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scroll-thin">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body)
}
export function Drawer({ open, onClose, title, children, footer, width = 'max-w-xl' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: string }) {
  const ref = useDialog(open, onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end bg-navy-950/25 animate-fade" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Detaljer'} className={cls('flex h-full w-full animate-slide flex-col bg-surface shadow-pop outline-none', width)}>
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5"><div className="min-w-0 flex-1 text-base font-semibold">{title}</div><IconButton label="Stäng" icon={X} onClick={onClose} /></header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scroll-thin">{children}</div>
        {footer && <footer className="flex flex-wrap gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body)
}
/** Meny som öppnas vid klick och stängs vid val, Escape eller klick utanför. */
export function Menu({ trigger, children, align = 'right', width = 'w-60', up }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: string; up?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  return <div ref={ref} className="relative">{trigger({ open, toggle: () => setOpen(!open) })}{open && <div className={cls('absolute z-30 animate-rise rounded-xl border border-line bg-surface p-1.5 shadow-pop', width, align === 'right' ? 'right-0' : 'left-0', up ? 'bottom-full mb-1.5' : 'top-full mt-1.5')}>{children(() => setOpen(false))}</div>}</div>
}
export function MenuItem({ icon: Icon, children, onClick, active, tone }: { icon?: LucideIcon; children: ReactNode; onClick: () => void; active?: boolean; tone?: 'err' }) {
  return <button type="button" onClick={onClick} className={cls('flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-canvas', tone === 'err' && 'text-err')}>{Icon && <Icon size={16} className={tone === 'err' ? '' : 'text-ink-3'} aria-hidden />}<span className="min-w-0 flex-1">{children}</span>{active && <Check size={15} className="text-cobalt-700" aria-label="Vald" />}</button>
}

export type SortDir = 'asc' | 'desc'
export function Th({ children, sort, active, dir, right, className }: { children?: ReactNode; sort?: () => void; active?: boolean; dir?: SortDir; right?: boolean; className?: string }) {
  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={cls('h-9 bg-canvas px-3 text-xs font-medium whitespace-nowrap text-ink-3 first:pl-5 last:pr-5', right ? 'text-right' : 'text-left', className)}>
      {sort ? <button type="button" onClick={sort} className={cls('inline-flex h-7 items-center gap-1 rounded hover:text-ink', active && 'text-ink')}>{children}{active ? dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden /> : <ChevronsUpDown size={12} className="opacity-50" aria-hidden />}</button> : children}
    </th>
  )
}
export const Td = ({ children, right, className, ...p }: { children?: ReactNode; right?: boolean; className?: string; onClick?: (e: React.MouseEvent) => void; colSpan?: number }) => <td {...p} className={cls('h-12 px-3 first:pl-5 last:pr-5', right && 'tnum text-right', className)}>{children}</td>
export const Table = ({ children, className }: { children: ReactNode; className?: string }) => <div className="relative overflow-x-auto scroll-thin"><table className={cls('w-full border-collapse text-[13px] [&_tbody_tr]:border-t [&_tbody_tr]:border-line-2', className)}>{children}</table></div>
export function Pager({ page, pages, total, size, onPage, onSize }: { page: number; pages: number; total: number; size: number; onPage: (n: number) => void; onSize: (n: number) => void }) {
  const f = new Intl.NumberFormat('sv-SE')
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-2.5 text-[13px] text-ink-2">
      <span className="tnum">{total ? `${f.format(page * size + 1)}–${f.format(Math.min(total, (page + 1) * size))} av ${f.format(total)}` : 'Inga träffar'}</span>
      <div className="flex items-center gap-2"><label className="flex items-center gap-2">Rader <Select value={size} onChange={(e) => onSize(Number(e.target.value))} className="w-20">{[25, 50, 100].map((n) => <option key={n}>{n}</option>)}</Select></label>
        <IconButton label="Föregående sida" icon={ChevronLeft} disabled={page === 0} onClick={() => onPage(page - 1)} /><span className="tnum">Sida {f.format(page + 1)} av {f.format(Math.max(1, pages))}</span><IconButton label="Nästa sida" icon={ChevronRight} disabled={page >= pages - 1} onClick={() => onPage(page + 1)} /></div>
    </div>
  )
}
export function Notice({ tone = 'info', children, title, className }: { tone?: 'info' | 'warn' | 'err' | 'ok'; children?: ReactNode; title?: ReactNode; className?: string }) {
  const I = tone === 'ok' ? Check : tone === 'info' ? Info : tone === 'warn' ? TriangleAlert : CircleAlert
  return <div className={cls('flex gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px]', TONE[tone], className)}><I size={16} className="mt-0.5 shrink-0" aria-hidden /><div className="min-w-0 text-ink">{title && <p className="font-medium">{title}</p>}{children && <div className={title ? 'text-ink-2' : ''}>{children}</div>}</div></div>
}
export const Empty = ({ icon: I = Search, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) => <div className="flex flex-col items-center px-6 py-12 text-center"><span className="mb-3 flex size-10 items-center justify-center rounded-lg border border-line bg-canvas text-ink-3"><I size={18} aria-hidden /></span><p className="font-medium">{title}</p>{children && <div className="mt-1 max-w-md text-[13px] text-ink-2">{children}</div>}</div>
export const Dl = ({ rows, cols = 2 }: { rows: [string, ReactNode][]; cols?: 1 | 2 | 3 }) => <dl className={cls('grid gap-x-6 gap-y-3', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-2 lg:grid-cols-3')}>{rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-ink-3">{k}</dt><dd className="break-words">{v || '–'}</dd></div>)}</dl>
export function Progress({ value, tone = 'cobalt', label }: { value: number; tone?: 'cobalt' | 'ok' | 'warn' | 'err'; label: string }) {
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-line-2"><div className={cls('h-full origin-left rounded-full transition-transform duration-200', tone === 'cobalt' ? 'bg-cobalt-600' : tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-err')} style={{ transform: `scaleX(${Math.max(0, Math.min(1, value / 100))})` }} /></div>
}
/** Klickbar tabellrad som också fungerar med tangentbord. */
export const rowProps = (go: () => void) => ({ onClick: go, tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) go() }, className: 'cursor-pointer transition-colors hover:bg-canvas focus-visible:bg-cobalt-50 focus-visible:outline-offset-[-2px]' })
export function ConfirmModal({ open, title, text, confirm, check, onConfirm, onClose, danger, children }: { open: boolean; title: string; text: ReactNode; confirm: string; check?: string; onConfirm: () => void; onClose: () => void; danger?: boolean; children?: ReactNode }) {
  const [ok, setOk] = useState(false)
  useEffect(() => { if (open) setOk(false) }, [open])
  return <Modal open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Avbryt</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!!check && !ok} onClick={() => { onConfirm(); onClose() }}>{confirm}</Button></>}><div className="space-y-3 text-ink-2">{text}{children}{check && <div className="rounded-lg border border-line bg-canvas px-3 py-2 text-ink"><Checkbox checked={ok} onChange={setOk} label={check} /></div>}</div></Modal>
}
