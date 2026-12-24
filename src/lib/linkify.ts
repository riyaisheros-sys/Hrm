// http(s)://… or www.… up to whitespace; trailing punctuation is left as text.
const URL_RE = /\b(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi
const TRAILING = /[.,;:!?)\]}'"]+$/

export type LinkPart = string | { href: string; label: string }

/** Split text into plain pieces and web addresses. */
export function splitLinks(text: string): LinkPart[] {
  const parts: LinkPart[] = []
  let last = 0
  for (const match of text.matchAll(URL_RE)) {
    const start = match.index ?? 0
    let raw = match[0]
    const trail = raw.match(TRAILING)?.[0] ?? ''
    if (trail) raw = raw.slice(0, -trail.length)
    if (!raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '')) continue
    if (start > last) parts.push(text.slice(last, start))
    parts.push({ href: /^www\./i.test(raw) ? `https://${raw}` : raw, label: raw })
    last = start + raw.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
