import { useRef, useState } from 'react'
import type { ClipboardEvent } from 'react'
import { Bold, ImagePlus, Link2, LoaderCircle, Quote } from 'lucide-react'
import { uploadImage } from './upload'
import RichText from './RichText'

/** Text box with picture upload (button or paste), quick formatting and a preview. */
export default function Composer({ value, onChange, label, rows = 6, maxLength = 10000, required }: {
  value: string; onChange: (value: string) => void; label: string; rows?: number; maxLength?: number; required?: boolean
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(false)

  const insert = (before: string, after = '', placeholder = '') => {
    const element = area.current
    const start = element?.selectionStart ?? value.length
    const end = element?.selectionEnd ?? value.length
    const selected = value.slice(start, end) || placeholder
    const next = value.slice(0, start) + before + selected + after + value.slice(end)
    onChange(next.slice(0, maxLength))
    requestAnimationFrame(() => {
      element?.focus()
      element?.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }

  const addFiles = async (files: File[]) => {
    setError('')
    for (const file of files.slice(0, 4)) {
      setUploading((count) => count + 1)
      try {
        const url = await uploadImage(file)
        const element = area.current
        const at = element?.selectionStart ?? value.length
        onChange(`${value.slice(0, at)}${at > 0 && value[at - 1] !== '\n' ? '\n' : ''}![image](${url})\n${value.slice(at)}`.slice(0, maxLength))
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Upload failed.')
      } finally {
        setUploading((count) => count - 1)
      }
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...event.clipboardData.files].filter((file) => file.type.startsWith('image/'))
    if (files.length) {
      event.preventDefault()
      void addFiles(files)
    }
  }

  return (
    <div className="composer">
      <div className="composer-bar">
        <span className="picker-label">{label}</span>
        <div className="composer-tools">
          <button type="button" className="mini" title="Bold" aria-label="Bold" onClick={() => insert('**', '**', 'bold text')}><Bold size={15} /></button>
          <button type="button" className="mini" title="Quote" aria-label="Quote" onClick={() => insert('> ', '', 'quote')}><Quote size={15} /></button>
          <button type="button" className="mini" title="Link" aria-label="Link" onClick={() => insert('https://', '', 'example.com')}><Link2 size={15} /></button>
          <button type="button" className="mini wide" onClick={() => fileInput.current?.click()} disabled={uploading > 0}>
            {uploading > 0 ? <LoaderCircle size={15} className="spin" aria-hidden="true" /> : <ImagePlus size={15} aria-hidden="true" />}
            {uploading > 0 ? 'Uploading…' : 'Picture'}
          </button>
          <button type="button" className={`mini wide ${preview ? 'on' : ''}`} onClick={() => setPreview(!preview)}>{preview ? 'Write' : 'Preview'}</button>
        </div>
      </div>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(event) => { void addFiles([...(event.target.files ?? [])]); event.target.value = '' }} />
      {preview ? (
        <div className="composer-preview">{value.trim() ? <RichText text={value} /> : <p className="muted">Nothing to preview yet.</p>}</div>
      ) : (
        <textarea ref={area} aria-label={label} rows={rows} value={value} maxLength={maxLength} required={required} onChange={(event) => onChange(event.target.value)} onPaste={onPaste}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith('image/'))
            if (files.length) { event.preventDefault(); void addFiles(files) }
          }}
          placeholder="Paste or drop pictures here too." />
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
