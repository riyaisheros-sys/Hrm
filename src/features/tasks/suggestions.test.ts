import { describe, expect, it } from 'vitest'
import { taskNamesPerGroup, taskSuggestions, type SuggestionSource } from './suggestions'

const t = (over: Partial<SuggestionSource>): SuggestionSource => ({
  title: 'CND Calling',
  category_id: 'rep',
  created_at: '2026-12-01T10:00:00Z',
  ...over,
})

describe('taskSuggestions', () => {
  const tasks = [
    t({ title: 'CND Calling', assignee: { full_name: 'Raj' }, created_at: '2026-12-02T10:00:00Z' }),
    t({
      title: 'cnd  calling ',
      assignee: { full_name: 'Riya' },
      description: 'Call the list',
      status: { is_terminal: true },
    }),
    t({
      title: 'Banking Statement',
      status: { is_terminal: true },
      created_at: '2026-12-05T10:00:00Z',
    }),
    t({ title: 'Visit', category_id: 'fac' }),
  ]

  it('lists one entry per task name in the group, open ones first', () => {
    expect(taskSuggestions(tasks, 'rep')).toEqual([
      {
        title: 'CND Calling',
        description: 'Call the list',
        nature: 'new',
        people: ['Raj', 'Riya'],
        open: 1,
        total: 2,
      },
      {
        title: 'Banking Statement',
        description: null,
        nature: 'new',
        people: [],
        open: 0,
        total: 1,
      },
    ])
  })

  it('narrows by what is typed and needs a group', () => {
    expect(taskSuggestions(tasks, 'rep', 'bank').map((s) => s.title)).toEqual(['Banking Statement'])
    expect(taskSuggestions(tasks, '')).toEqual([])
  })

  it('counts task names per group', () => {
    expect(taskNamesPerGroup(tasks)).toEqual(
      new Map([
        ['rep', 2],
        ['fac', 1],
      ]),
    )
  })
})
