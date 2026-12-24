import { describe, expect, it } from 'vitest'
import { splitLinks } from './linkify'

describe('splitLinks', () => {
  it('turns web addresses into links and keeps the rest as text', () => {
    expect(splitLinks('Watch https://youtu.be/abc then read www.example.com/guide.')).toEqual([
      'Watch ',
      { href: 'https://youtu.be/abc', label: 'https://youtu.be/abc' },
      ' then read ',
      { href: 'https://www.example.com/guide', label: 'www.example.com/guide' },
      '.',
    ])
  })

  it('leaves closing brackets and text without links alone', () => {
    expect(splitLinks('(see http://a.test/x?y=1)')).toEqual([
      '(see ',
      { href: 'http://a.test/x?y=1', label: 'http://a.test/x?y=1' },
      ')',
    ])
    expect(splitLinks('No links here')).toEqual(['No links here'])
  })
})
