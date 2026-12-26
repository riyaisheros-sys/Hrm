import { describe, expect, it } from 'vitest'
import { dayTimeline, nextSlot } from './util'

const slot = (start_time: string, end_time: string) => ({ start_time, end_time })
const morning = slot('10:00:00', '12:00:00')
const afternoon = slot('12:30:00', '14:30:00')

describe('next free planning slot', () => {
  it('starts at the live time, respecting opening time and the end of the shift', () => {
    expect(nextSlot([], '10:00', '18:30', 2, '11:07')).toEqual({ start: '11:07', end: '13:07' })
    expect(nextSlot([], '10:00', '18:30', 2, '09:01')).toEqual({ start: '10:00', end: '12:00' })
    expect(nextSlot([], '10:00', '18:30', 2, '18:01')).toEqual({ start: '18:01', end: '18:30' })
  })
  it('skips occupied time and stops before a later booking', () => {
    expect(nextSlot([afternoon, morning], '10:00', '18:30', 2, '11:07')).toEqual({
      start: '12:00',
      end: '12:30',
    })
    expect(nextSlot([morning, afternoon], '10:00', '18:30', 2, '15:07')).toEqual({
      start: '15:07',
      end: '17:07',
    })
  })
  it('fills missing hours on another date or after the shift', () => {
    for (const now of [undefined, '21:00'])
      expect(nextSlot([morning], '10:00', '18:30', 2, now)).toEqual({
        start: '12:00',
        end: '14:00',
      })
  })
  it('returns no suggestion for a full calendar date', () => {
    expect(nextSlot([slot('00:00', '23:59')], '10:00', '18:30', 2, '11:00')).toBeNull()
  })
})

describe('planning timeline', () => {
  it('shows only interior breaks and excludes them from planned minutes', () => {
    const timeline = dayTimeline([afternoon, morning, slot('15:00', '16:00')])
    expect(timeline.planned).toBe(300)
    expect(timeline.breaks).toBe(60)
    expect(timeline.rows[1]).toEqual({ start: '12:00', end: '12:30', duration: 30 })
    expect(timeline.rows[3]).toEqual({ start: '14:30', end: '15:00', duration: 30 })
  })
  it('ignores invalid times and merges adjacent or overlapping intervals', () => {
    const timeline = dayTimeline([
      morning,
      slot('11:00', '11:30'),
      slot('12:00', '13:00'),
      slot('15:00', '14:00'),
      { start_time: null, end_time: null },
    ])
    expect(timeline.planned).toBe(180)
    expect(timeline.breaks).toBe(0)
  })
})
