import { Fragment } from 'react'
import { splitLinks } from '@/lib/linkify'

/** Plain text with web addresses turned into links that open in a new tab. */
export function Linkify({ text }: { text: string | null | undefined }) {
  if (!text) return null
  return (
    <>
      {splitLinks(text).map((part, i) =>
        typeof part === 'string' ? (
          <Fragment key={i}>{part}</Fragment>
        ) : (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="content-link"
            className="text-brand-600 hover:text-brand-700 break-all underline"
          >
            {part.label}
          </a>
        ),
      )}
    </>
  )
}
