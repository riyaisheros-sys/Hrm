import { useEffect, type CSSProperties } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/**
 * Platform-wide table heading colour (set in Centralized Masters).
 *
 * The colour is stored once for the whole organisation in `app_appearance`.
 * Where that table is not there yet, it is kept in this browser only, so the
 * option still works. The last known colour is cached locally either way so
 * the page paints in the right colour before the network answers.
 */

const CACHE_KEY = 'hrms:table-head-colour'
const HEX = /^#[0-9a-fA-F]{6}$/

export const HEADING_COLOUR_PRESETS: { label: string; value: string }[] = [
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Navy', value: '#1e3a8a' },
  { label: 'Slate', value: '#334155' },
  { label: 'Teal', value: '#0f766e' },
  { label: 'Green', value: '#15803d' },
  { label: 'Maroon', value: '#9f1239' },
  { label: 'Sky', value: '#bae6fd' },
  { label: 'Mint', value: '#bbf7d0' },
  { label: 'Yellow', value: '#fde68a' },
  { label: 'Rose', value: '#fecdd3' },
]

export const normaliseColour = (value: unknown): string | null =>
  typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : null

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** Dark text on light headings, white text on dark ones. */
export function headingTextColour(hex: string): string {
  return luminance(hex) > 0.45 ? '#1e293b' : '#ffffff'
}

/** Background of table headings when no platform colour is chosen (slate-50). */
export const DEFAULT_HEADING_BG = '#f8fafc'

/**
 * Whether `text` can be read on `background` (contrast of at least 3:1, the
 * WCAG level for bold / UI text). Anything that is not a hex colour passes.
 */
export function readableOn(text: string, background: string): boolean {
  const a = normaliseColour(text)
  const b = normaliseColour(background)
  if (!a || !b) return true
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05) >= 3
}

export function readCachedHeadingColour(): string | null {
  try {
    return normaliseColour(localStorage.getItem(CACHE_KEY))
  } catch {
    return null
  }
}

function writeCachedHeadingColour(colour: string | null) {
  try {
    if (colour) localStorage.setItem(CACHE_KEY, colour)
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    // Private windows may refuse storage; the colour still applies this visit.
  }
}

/** Paint (or clear) the heading colour on every table in the app. */
export function applyHeadingColour(colour: string | null) {
  const root = document.documentElement
  const hex = normaliseColour(colour)
  if (!hex) {
    root.removeAttribute('data-table-head')
    root.style.removeProperty('--table-head-bg')
    root.style.removeProperty('--table-head-text')
    return
  }
  root.setAttribute('data-table-head', '')
  root.style.setProperty('--table-head-bg', hex)
  root.style.setProperty('--table-head-text', headingTextColour(hex))
}

interface Appearance {
  /** True when the colour is stored for the whole organisation. */
  shared: boolean
  colour: string | null
}

export function useHeadingColour() {
  return useQuery({
    queryKey: ['app-appearance'],
    staleTime: 60_000,
    queryFn: async (): Promise<Appearance> => {
      const { data, error } = await supabase
        .from('app_appearance' as never)
        .select('table_head_color')
        .maybeSingle()
      if (error) return { shared: false, colour: readCachedHeadingColour() }
      const row = data as { table_head_color: string | null } | null
      return { shared: true, colour: normaliseColour(row?.table_head_color) }
    },
  })
}

/** Keeps the page painted in the saved colour; mount once in the app shell. */
export function useApplyHeadingColour() {
  const { data } = useHeadingColour()
  useEffect(() => {
    if (!data) return
    writeCachedHeadingColour(data.colour)
    applyHeadingColour(data.colour)
  }, [data])
}

export function useSaveHeadingColour() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { colour: string | null; shared: boolean }) => {
      const colour = normaliseColour(input.colour)
      if (input.shared) {
        const { data, error } = await supabase
          .from('app_appearance' as never)
          .upsert({ id: true, table_head_color: colour } as never)
          .select('id')
        if (error) throw error
        if (!(data as unknown[] | null)?.length) {
          throw new Error('Not allowed to change the heading colour')
        }
      }
      writeCachedHeadingColour(colour)
      return colour
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['app-appearance'] }),
  })
}

/* ------------------------------------------------------------------------- *
 * Individual heading colours (client, 30 Dec): one colour per heading, e.g.
 * "People" in Centralized Masters or "Entries" in the sidebar. A heading can
 * have a text colour, a highlight (background) colour, or both.
 * ------------------------------------------------------------------------- */

export interface HeadingColour {
  text: string | null
  bg: string | null
}

/** Heading key → colour. Keys: `masters:<Section>` or a sidebar section id. */
export type HeadingColourMap = Record<string, HeadingColour>

/** Default colour of section headings (slate-500). */
export const DEFAULT_SECTION_HEADING_TEXT = '#64748b'

export const TEXT_COLOUR_PRESETS: { label: string; value: string }[] = [
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Blue', value: '#1d4ed8' },
  { label: 'Navy', value: '#1e3a8a' },
  { label: 'Teal', value: '#0f766e' },
  { label: 'Green', value: '#15803d' },
  { label: 'Orange', value: '#c2410c' },
  { label: 'Maroon', value: '#9f1239' },
  { label: 'Purple', value: '#7e22ce' },
  { label: 'Slate', value: '#334155' },
  { label: 'Black', value: '#0f172a' },
]

export const HIGHLIGHT_PRESETS: { label: string; value: string }[] = [
  { label: 'Sky', value: '#bae6fd' },
  { label: 'Mint', value: '#bbf7d0' },
  { label: 'Yellow', value: '#fde68a' },
  { label: 'Peach', value: '#fed7aa' },
  { label: 'Rose', value: '#fecdd3' },
  { label: 'Lavender', value: '#e9d5ff' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Navy', value: '#1e3a8a' },
  { label: 'Teal', value: '#0f766e' },
  { label: 'Maroon', value: '#9f1239' },
]

/** Keeps only well-formed entries (at least one valid hex colour). */
export function normaliseHeadingColours(
  value: unknown,
  isValidKey: (key: string) => boolean = () => true,
): HeadingColourMap {
  const out: HeadingColourMap = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!key || key.length > 120 || !isValidKey(key)) continue
    const entry = (raw ?? {}) as { text?: unknown; bg?: unknown }
    const text = normaliseColour(entry.text)
    const bg = normaliseColour(entry.bg)
    if (text || bg) out[key] = { text, bg }
  }
  return out
}

/** Sets (or, with no colours left, removes) one heading's colour. */
export function withHeadingColour(
  map: HeadingColourMap,
  key: string,
  colour: HeadingColour | null | undefined,
): HeadingColourMap {
  const next = { ...map }
  const text = normaliseColour(colour?.text)
  const bg = normaliseColour(colour?.bg)
  if (text || bg) next[key] = { text, bg }
  else delete next[key]
  return next
}

/**
 * Inline style for a heading. A chosen text colour that would be hard to read
 * (on its highlight, or on the page when there is none) is swapped for dark or
 * white text, and `unreadable` says so for the picker to explain.
 */
export function headingColourStyle(
  colour: HeadingColour | null | undefined,
  pageBackground: string,
): { style?: CSSProperties; unreadable: boolean } {
  const text = normaliseColour(colour?.text)
  const bg = normaliseColour(colour?.bg)
  if (!text && !bg) return { unreadable: false }
  const behind = bg ?? pageBackground
  const unreadable = !!text && !readableOn(text, behind)
  const color =
    text && !unreadable ? text : bg || unreadable ? headingTextColour(behind) : undefined
  return {
    unreadable,
    style: { color, ...(bg ? { backgroundColor: bg } : {}) },
  }
}

interface SectionHeadingColours {
  /** False until the database update with heading colours is applied. */
  supported: boolean
  colours: HeadingColourMap
}

/** Centralized Masters section heading colours (one set for everyone). */
export function useSectionHeadingColours() {
  return useQuery({
    queryKey: ['app-appearance', 'headings'],
    staleTime: 60_000,
    queryFn: async (): Promise<SectionHeadingColours> => {
      const { data, error } = await supabase
        .from('app_appearance' as never)
        .select('heading_colors')
        .maybeSingle()
      if (error) return { supported: false, colours: {} }
      const row = data as { heading_colors?: unknown } | null
      return { supported: true, colours: normaliseHeadingColours(row?.heading_colors) }
    },
  })
}

export function useSaveSectionHeadingColours() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (colours: HeadingColourMap) => {
      const clean = normaliseHeadingColours(colours)
      const { data, error } = await supabase
        .from('app_appearance' as never)
        .update({ heading_colors: clean } as never)
        .eq('id' as never, true as never)
        .select('id')
      if (error) throw error
      if (!(data as unknown[] | null)?.length) {
        throw new Error('Not allowed to change heading colours')
      }
      return clean
    },
    onSuccess: (clean) => {
      qc.setQueryData(['app-appearance', 'headings'], { supported: true, colours: clean })
      void qc.invalidateQueries({ queryKey: ['app-appearance', 'headings'] })
    },
  })
}
