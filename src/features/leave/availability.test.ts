import { describe, expect, it } from 'vitest'
import { dayCount, defaultLeaveOption, leaveLeft, leaveOptions, leaveYear } from './availability'

const types = [
  { id: 'casual', name: 'Casual', is_paid: true, is_active: true },
  { id: 'paid', name: 'Paid', is_paid: true, is_active: true },
  { id: 'sick', name: 'Sick', is_paid: true, is_active: true },
  { id: 'unpaid', name: 'Unpaid', is_paid: false, is_active: true },
  { id: 'old', name: 'Old paid type', is_paid: true, is_active: false },
]
const bal = (leave_type_id: string, allocated: number, used: number, year = 2026) => ({
  leave_type_id,
  year,
  allocated,
  used,
})
const req = (
  id: string,
  leave_type_id: string,
  days: number,
  status = 'pending',
  start = '2026-12-10',
) => ({
  id,
  leave_type_id,
  status,
  start_date: start,
  days,
})

describe('leave types offered by balance', () => {
  it('hides paid types with nothing left and keeps unpaid', () => {
    const balances = [bal('paid', 12, 2), bal('casual', 0, 0), bal('sick', 6, 6), bal('old', 5, 0)]
    const options = leaveOptions(types, 2026, balances, [])
    expect(options.map((o) => [o.type.id, o.left])).toEqual([
      ['paid', 10],
      ['unpaid', null],
    ])
    // Paid is the default even when listed after Casual.
    expect(defaultLeaveOption(options)?.type.id).toBe('paid')
  })

  it('counts days waiting for approval, but not the request being edited', () => {
    const balances = [bal('paid', 3, 1)]
    const requests = [
      req('a', 'paid', 1.5),
      req('b', 'paid', 0.5, 'approved'), // already in "used"
      req('c', 'paid', 2, 'pending', '2027-01-04'), // another year
    ]
    expect(leaveLeft('paid', 2026, balances, requests)).toBe(0.5)
    expect(leaveLeft('paid', 2026, balances, requests, 'a')).toBe(2)
  })

  it('pre-selects unpaid, not Casual or Sick, once Paid is used up', () => {
    const balances = [bal('paid', 2, 2), bal('casual', 0, 0), bal('sick', 6, 0)]
    const options = leaveOptions(types, 2026, balances, [])
    expect(options.map((o) => o.type.id)).toEqual(['sick', 'unpaid'])
    expect(defaultLeaveOption(options)?.type.id).toBe('unpaid')
  })

  it('offers only unpaid, selected, when every paid balance is used up', () => {
    const balances = [bal('paid', 2, 5), bal('casual', 0, 0), bal('sick', 0, 0)]
    const options = leaveOptions(types, 2026, balances, [])
    expect(options.map((o) => o.type.id)).toEqual(['unpaid'])
    expect(defaultLeaveOption(options)?.type.id).toBe('unpaid')
  })

  it('treats a year without balances as nothing left', () => {
    const options = leaveOptions(types, 2027, [bal('paid', 12, 0, 2026)], [])
    expect(options.map((o) => o.type.id)).toEqual(['unpaid'])
  })

  it('keeps a type with part of a day left, without float noise', () => {
    const balances = [bal('casual', 1, 0.7)]
    expect(leaveLeft('casual', 2026, balances, [req('q', 'casual', 0.05)])).toBe(0.25)
  })

  it('uses the start date year, or this year before a date is picked', () => {
    expect(leaveYear('2027-01-02')).toBe(2027)
    expect(leaveYear('', new Date('2026-12-30T10:00:00'))).toBe(2026)
  })

  it('formats day counts', () => {
    expect(dayCount(1)).toBe('1 day')
    expect(dayCount(0.5)).toBe('0.5 day')
    expect(dayCount(2.5)).toBe('2.5 days')
  })
})
