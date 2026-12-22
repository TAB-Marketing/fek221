import { useState } from 'react'
import { Button, Textarea } from '.'
import { relative } from '@/lib/format'
import { useStore } from '@/store/store'

export function Comments({ id }: { id: string }) {
  const { comments, addComment } = useStore()
  const [text, setText] = useState('')
  const own = comments.filter((c) => c.ref === id)
  return (
    <div className="space-y-3">
      {own.map((c) => <div key={c.id} className="rounded-lg border border-line px-3.5 py-2.5"><p className="text-[13px] text-ink-3"><span className="font-medium text-ink">{c.user}</span> · {relative(c.at)}</p><p className="mt-0.5 whitespace-pre-wrap">{c.text}</p></div>)}
      {!own.length && <p className="text-[13px] text-ink-3">Inga kommentarer ännu.</p>}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { addComment(id, text.trim()); setText('') } }}><Textarea aria-label="Ny intern kommentar" value={text} onChange={(e) => setText(e.target.value)} placeholder="Skriv en intern kommentar" className="min-h-16" /><div className="mt-2 flex justify-end"><Button type="submit" size="sm" disabled={!text.trim()}>Spara kommentar</Button></div></form>
    </div>
  )
}
