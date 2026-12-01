import { describe, expect, it } from 'vitest'
import { splitLeave, workingDates } from './split'

const none = new Set<string>()
const brief = (p: ReturnType<typeof splitLeave>) =>
  p.map((x) => `${x.paid ? 'P' : 'U'} ${x.start.slice(5)}..${x.end.slice(5)} ${x.days}`)

describe('splitting one leave into paid and unpaid', () => {
  it('1 paid, the rest unpaid', () => {
    expect(brief(splitLeave('2026-12-07', '2026-12-10', 1, none))).toEqual([
      'P 12-07..12-07 1',
      'U 12-08..12-10 3',
    ])
  })
  it('never spends a paid day on a Sunday or holiday', () => {
    // Sun 6 Dec is off; the paid days land on Sat 5 and Mon 7.
    expect(brief(splitLeave('2026-12-05', '2026-12-08', 2, none))).toEqual([
      'P 12-05..12-05 1',
      'P 12-07..12-07 1',
      'U 12-08..12-08 1',
    ])
    expect(brief(splitLeave('2026-12-06', '2026-12-08', 1, new Set(['2026-12-07'])))).toEqual([
      'P 12-08..12-08 1',
    ])
  })
  it('keeps unpaid days together across a Sunday, and drops off days at the ends', () => {
    expect(brief(splitLeave('2026-12-04', '2026-12-13', 1, none))).toEqual([
      'P 12-04..12-04 1',
      'U 12-05..12-12 8',
    ])
  })
  it('does not bridge the Sunday between a paid and an unpaid day', () => {
    expect(brief(splitLeave('2026-12-05', '2026-12-07', 1, none))).toEqual([
      'P 12-05..12-05 1',
      'U 12-07..12-07 1',
    ])
  })
  it('crosses the year end and covers every working day exactly once', () => {
    const parts = splitLeave('2026-12-28', '2027-01-05', 3, new Set(['2027-01-01']))
    const covered = parts.flatMap((p) => workingDates(p.start, p.end, new Set(['2027-01-01'])))
    expect(covered).toEqual(workingDates('2026-12-28', '2027-01-05', new Set(['2027-01-01'])))
  })
  it('handles nothing to split', () => {
    expect(splitLeave('', '', 1, none)).toEqual([])
    expect(splitLeave('2026-12-10', '2026-12-07', 1, none)).toEqual([])
  })
})
