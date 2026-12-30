import { describe, expect, it } from 'vitest'
import { syncSummary } from './syncSummary'

describe('task master sync summary', () => {
  it('says what changed in people’s Tasks lists', () => {
    expect(syncSummary(null)).toBe('')
    expect(syncSummary({ created: 0, updated: 0, removed: 0, kept: 0 })).toBe('')
    expect(syncSummary({ created: 2, updated: 0, removed: 0, kept: 0 })).toBe(
      "added to 2 people's Tasks",
    )
    expect(syncSummary({ created: 1, updated: 1, removed: 1, kept: 1 })).toBe(
      "added to 1 person's Tasks · 1 open task updated · removed from 1 person's Tasks (not started yet) · 1 task kept because it was already started",
    )
    expect(syncSummary({ created: 0, updated: 3, removed: 0, kept: 2 })).toBe(
      '3 open tasks updated · 2 tasks kept because they were already started',
    )
  })
})
