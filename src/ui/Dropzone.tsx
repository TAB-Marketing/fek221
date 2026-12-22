import { FileUp, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { cls } from '@/lib/format'

/** Filyta med dra och släpp. Hela ytan är en etikett till ett vanligt filfält, så den fungerar även med tangentbord. */
export function Dropzone({ onFiles, accept, multiple, title, sub, busy, compact }: { onFiles: (f: File[]) => void; accept: string; multiple?: boolean; title: string; sub?: string; busy?: boolean; compact?: boolean }) {
  const [over, setOver] = useState(false)
  const take = (l: FileList | null) => { if (l?.length) onFiles(multiple ? [...l] : [l[0]]) }
  const I = busy ? LoaderCircle : FileUp
  return (
    <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) take(e.dataTransfer.files) }}
      className={cls('flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt-600', compact ? 'px-3 py-4' : 'min-h-40 px-6 py-8', over ? 'border-cobalt-600 bg-cobalt-50' : 'border-ink-3/50 bg-canvas hover:border-cobalt-600 hover:bg-cobalt-50')}>
      <I size={20} className={cls('mb-2 text-ink-3', busy && 'animate-spin')} aria-hidden /><span className="font-medium">{busy ? 'Läser filen' : title}</span>{sub && <span className="mt-0.5 max-w-md text-[13px] text-ink-3">{sub}</span>}
      <input type="file" accept={accept} multiple={multiple} disabled={busy} className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = '' }} />
    </label>
  )
}
