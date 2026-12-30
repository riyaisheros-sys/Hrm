import { describe, expect, it } from 'vitest'
import {
  moveSidebarItem,
  moveSidebarItemBy,
  normalizeSidebarPreferences,
} from './sidebar-preferences'

describe('sidebar preferences', () => {
  it('keeps saved order, removes stale ids, and appends new modules', () => {
    expect(
      normalizeSidebarPreferences(['dashboard', 'tasks', 'leave'], {
        order: ['tasks', 'removed', 'dashboard', 'tasks'],
        hidden: ['leave', 'removed', 'leave'],
        collapsed: true,
      }),
    ).toEqual({
      order: ['tasks', 'dashboard', 'leave'],
      hidden: ['leave'],
      collapsed: true,
      collapsedGroups: [],
      itemGroups: {},
      sections: [],
      headingColors: {},
    })
  })

  it('keeps heading colours of existing sections only, with valid colours', () => {
    const prefs = normalizeSidebarPreferences(['dashboard', 'tasks'], {
      sections: [{ id: 'sec_hr12345', label: 'HR' }],
      headingColors: {
        entries: { text: '#15803D', bg: '#bbf7d0' },
        reports: { text: 'red', bg: null },
        sec_hr12345: { text: null, bg: '#e9d5ff' },
        sec_gone12345: { text: '#000000', bg: null },
        bogus: { text: '#000000', bg: null },
      } as never,
    })
    expect(prefs.headingColors).toEqual({
      entries: { text: '#15803d', bg: '#bbf7d0' },
      sec_hr12345: { text: null, bg: '#e9d5ff' },
    })
  })

  it('keeps tabs moved to a section and drops moves into deleted sections', () => {
    const prefs = normalizeSidebarPreferences(['dashboard', 'tasks', 'leave'], {
      itemGroups: {
        tasks: 'reports',
        leave: 'sec_gone12345',
        removed: 'reports',
        dashboard: 'sec_hr12345',
      },
      sections: [
        { id: 'sec_hr12345', label: '  HR  ' },
        { id: 'bad id', label: 'Nope' },
        { id: 'sec_empty1234', label: '' },
      ],
    })
    expect(prefs.sections).toEqual([{ id: 'sec_hr12345', label: 'HR' }])
    expect(prefs.itemGroups).toEqual({ tasks: 'reports', dashboard: 'sec_hr12345' })
  })

  it('moves an item by drag target or one keyboard step', () => {
    expect(moveSidebarItem(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
    expect(moveSidebarItemBy(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(moveSidebarItemBy(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
  })
})
