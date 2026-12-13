import type { ReactNode } from 'react'

const IMAGE_LINE = /^!\[([^\]]{0,100})\]\((https:\/\/[^\s)]+)\)$/
const INLINE = /(\*\*[^*\n]{1,200}\*\*|https:\/\/[^\s<>()]+[^\s<>().,!?;:'"])/g

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (index % 2 === 0) return part
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    return <a key={index} href={part} target="_blank" rel="nofollow ugc noopener noreferrer">{part.replace(/^https:\/\//, '')}</a>
  })
}

/**
 * Safe post formatting. Everything is rendered as text by React (never as HTML).
 * Supported: ![alt](https://image) on its own line, links, **bold**, "> " quotes.
 */
export default function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let quote: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push(<p key={blocks.length} className="plain">{inline(paragraph.join('\n'))}</p>)
    if (quote.length) blocks.push(<blockquote key={blocks.length} className="plain">{inline(quote.join('\n'))}</blockquote>)
    paragraph = []
    quote = []
  }
  for (const line of text.split('\n')) {
    const image = IMAGE_LINE.exec(line.trim())
    if (image) {
      flush()
      blocks.push(
        <a key={blocks.length} className="post-image" href={image[2]} target="_blank" rel="nofollow ugc noopener noreferrer">
          <img src={image[2]} alt={image[1] || 'Posted image'} loading="lazy" referrerPolicy="no-referrer" />
        </a>,
      )
    } else if (line.startsWith('> ')) {
      if (paragraph.length) flush()
      quote.push(line.slice(2))
    } else if (!line.trim()) {
      flush()
    } else {
      if (quote.length) flush()
      paragraph.push(line)
    }
  }
  flush()
  return <div className="rich">{blocks}</div>
}
