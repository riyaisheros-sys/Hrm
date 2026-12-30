import { afterEach, describe, expect, it } from 'vitest'
import {
  applyHeadingColour,
  DEFAULT_HEADING_BG,
  headingColourStyle,
  headingTextColour,
  normaliseColour,
  normaliseHeadingColours,
  readableOn,
  withHeadingColour,
} from './appearance'

describe('table heading colour', () => {
  afterEach(() => applyHeadingColour(null))

  it('accepts only six-digit hex colours', () => {
    expect(normaliseColour('#4F46E5')).toBe('#4f46e5')
    expect(normaliseColour('red')).toBeNull()
    expect(normaliseColour('#fff')).toBeNull()
    expect(normaliseColour(null)).toBeNull()
  })

  it('picks readable text for dark and light headings', () => {
    expect(headingTextColour('#1e3a8a')).toBe('#ffffff')
    expect(headingTextColour('#4f46e5')).toBe('#ffffff')
    expect(headingTextColour('#fde68a')).toBe('#1e293b')
    expect(headingTextColour('#bae6fd')).toBe('#1e293b')
  })

  it('paints and clears the colour on the document', () => {
    const root = document.documentElement
    applyHeadingColour('#0f766e')
    expect(root.hasAttribute('data-table-head')).toBe(true)
    expect(root.style.getPropertyValue('--table-head-bg')).toBe('#0f766e')
    expect(root.style.getPropertyValue('--table-head-text')).toBe('#ffffff')
    applyHeadingColour(null)
    expect(root.hasAttribute('data-table-head')).toBe(false)
    expect(root.style.getPropertyValue('--table-head-bg')).toBe('')
  })
})

describe('per-heading colour readability', () => {
  it('rejects colours too close to the heading background', () => {
    expect(readableOn('#1f2937', '#1e3a8a')).toBe(false) // dark grey on navy
    expect(readableOn('#2563eb', '#1e3a8a')).toBe(false) // blue on navy
    expect(readableOn('#ffffff', '#1e3a8a')).toBe(true)
    expect(readableOn('#fbbf24', '#1e3a8a')).toBe(true) // amber on navy
    expect(readableOn('#1f2937', DEFAULT_HEADING_BG)).toBe(true)
    expect(readableOn('#fde68a', DEFAULT_HEADING_BG)).toBe(false) // pale yellow on grey-white
  })
})

describe('individual heading colours', () => {
  it('keeps only valid colours and allowed keys', () => {
    expect(
      normaliseHeadingColours(
        {
          'masters:People': { text: '#4F46E5', bg: 'nope' },
          'masters:Tasks': { text: null, bg: '#fde68a' },
          'masters:Leave': { text: 'blue', bg: null },
          other: { text: '#000000' },
        },
        (key) => key.startsWith('masters:'),
      ),
    ).toEqual({
      'masters:People': { text: '#4f46e5', bg: null },
      'masters:Tasks': { text: null, bg: '#fde68a' },
    })
    expect(normaliseHeadingColours(null)).toEqual({})
    expect(normaliseHeadingColours(['#000000'])).toEqual({})
  })

  it('sets one heading without touching the others, and removes it when cleared', () => {
    const start = { 'masters:People': { text: '#4f46e5', bg: null } }
    const withTasks = withHeadingColour(start, 'masters:Tasks', { text: null, bg: '#fde68a' })
    expect(withTasks).toEqual({
      'masters:People': { text: '#4f46e5', bg: null },
      'masters:Tasks': { text: null, bg: '#fde68a' },
    })
    expect(withHeadingColour(withTasks, 'masters:People', { text: null, bg: null })).toEqual({
      'masters:Tasks': { text: null, bg: '#fde68a' },
    })
  })

  it('keeps heading text readable', () => {
    // Chosen text on a fitting highlight is kept.
    expect(headingColourStyle({ text: '#15803d', bg: '#bbf7d0' }, '#ffffff')).toEqual({
      unreadable: false,
      style: { color: '#15803d', backgroundColor: '#bbf7d0' },
    })
    // Indigo text on a navy highlight is swapped for white.
    expect(headingColourStyle({ text: '#4f46e5', bg: '#1e3a8a' }, '#ffffff')).toEqual({
      unreadable: true,
      style: { color: '#ffffff', backgroundColor: '#1e3a8a' },
    })
    // Highlight only: dark text on light, white on dark.
    expect(headingColourStyle({ text: null, bg: '#fde68a' }, '#ffffff').style?.color).toBe(
      '#1e293b',
    )
    expect(headingColourStyle({ text: null, bg: '#0f766e' }, '#ffffff').style?.color).toBe(
      '#ffffff',
    )
    // Pale text on the white page is not readable.
    expect(headingColourStyle({ text: '#fde68a', bg: null }, '#ffffff').unreadable).toBe(true)
    expect(headingColourStyle(undefined, '#ffffff')).toEqual({ unreadable: false })
  })
})
