/** Symbolen är ett C format som ett dokument med vikt hörn, där bocken stänger formen. */
export const LogoMark = ({ size = 28, onDark }: { size?: number; onDark?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M23 9.5 17.5 4H9a4 4 0 0 0-4 4v16a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4" stroke={onDark ? '#fff' : 'var(--color-ink)'} strokeWidth="2.8" />
    <path d="M17.5 4v3.5a2 2 0 0 0 2 2H23" stroke={onDark ? '#fff' : 'var(--color-ink)'} strokeWidth="2" />
    <path d="m11.5 17 4.4 4.4L28 11.8" stroke={onDark ? 'var(--color-accent-soft)' : 'var(--color-cobalt-600)'} strokeWidth="3.2" />
  </svg>
)
export const Logo = ({ onDark }: { onDark?: boolean }) => <span className="inline-flex items-center gap-2.5"><LogoMark size={26} onDark={onDark} /><span className={`text-[17px] font-semibold tracking-[-0.02em] ${onDark ? 'text-white' : 'text-ink'}`}>ClearPort</span></span>
