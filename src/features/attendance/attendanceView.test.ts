import { describe, expect, it } from 'vitest'
import { datesDesc, minuteOfDay, monthStats, segments, shortDuration, weekOf } from './attendanceView'

describe('my attendance helpers', () => {
  it('reads minutes after midnight in the office timezone', () => {
    expect(minuteOfDay('2026-12-01T04:35:00Z', 'Asia/Kolkata')).toBe(10 * 60 + 5)
  })
  it('pairs punches into worked stretches, keeping an open one until now', () => {
    const p = (type: string, iso: string) => ({ punch_type: type, punched_at: iso })
    const tz = 'Asia/Kolkata'
    expect(
      segments(
        [p('in', '2026-12-01T04:30:00Z'), p('out', '2026-12-01T08:00:00Z'), p('in', '2026-12-01T08:30:00Z')],
        tz,
        17 * 60,
      ),
    ).toEqual([
      [600, 810],
      [840, 1020],
    ])
    expect(segments([p('out', '2026-12-01T08:00:00Z')], tz, null)).toEqual([])
  })
  it('averages worked days and on-time arrivals', () => {
    expect(
      monthStats([
        { status: 'full_day', worked_minutes: 540, is_late: false },
        { status: 'half_day', worked_minutes: 300, is_late: true },
        { status: 'absent', worked_minutes: 0, is_late: false },
      ]),
    ).toEqual({ avgMinutes: 420, onTimePct: 50, days: 2 })
    expect(monthStats([])).toBeNull()
  })
  it('lists dates and weeks', () => {
    expect(datesDesc('2026-11-29', '2026-12-01')).toEqual(['2026-12-01', '2026-11-30', '2026-11-29'])
    expect(weekOf('2026-12-03')).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ])
    expect(shortDuration(73)).toBe('1h 13m')
    expect(shortDuration(45)).toBe('45m')
  })
})
