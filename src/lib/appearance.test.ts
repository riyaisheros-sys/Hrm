import { afterEach, describe, expect, it } from 'vitest'
import {
  applyHeadingColour,
  DEFAULT_HEADING_BG,
  headingTextColour,
  normaliseColour,
  readableOn,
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
