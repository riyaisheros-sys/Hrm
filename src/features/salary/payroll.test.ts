import { describe, expect, it } from 'vitest'
import {
  computePayroll,
  datesOfMonth,
  type PayrollInput,
} from '../../../supabase/functions/calculate-salary/calc'

const policy = {
  working_days_per_month: 26,
  half_day_factor: 0.5,
  quarter_day_factor: 0.25,
  paid_leave_paid: true,
  late_penalty_per_day: 0,
  overtime_rate_per_hour: 0,
  planning_penalty_per_day: 0,
}

const isSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0
const NOV = datesOfMonth('2026-11') // 30 days, Sundays on 1, 8, 15, 22, 29
const novWorkingDays = NOV.filter((d) => !isSunday(d)) // 25

const day = (work_date: string, status = 'full_day') => ({
  work_date,
  status,
  is_late: false,
  overtime_minutes: 0,
})

const paidLeave = (date: string, duration = 'full_day', is_paid = true) => ({
  start_date: date,
  end_date: date,
  duration,
  is_paid,
})

function input(over: Partial<PayrollInput>): PayrollInput {
  return {
    month: '2026-11',
    today: '2026-11-30',
    monthlyCtc: 18000,
    policy,
    days: [],
    leaves: [],
    holidays: [],
    compliantDates: NOV,
    adjustments: [],
    joinedOn: null,
    ...over,
  }
}

describe('computePayroll', () => {
  it('pays a full month in full: working days + Sundays = calendar days', () => {
    const r = computePayroll(input({ days: novWorkingDays.map((d) => day(d)) }))
    expect(r.breakdown.sundays).toBe(5)
    expect(r.breakdown.paidUnits).toBe(30)
    expect(r.breakdown.perDay).toBe(600)
    expect(r.gross).toBe(18000)
  })

  it('mid-month: 13 present + 1 paid leave + the 3 Sundays so far', () => {
    const r = computePayroll(
      input({
        today: '2026-11-20',
        days: novWorkingDays.slice(0, 13).map((d) => day(d)),
        leaves: [paidLeave('2026-11-20')],
      }),
    )
    expect(r.breakdown.sundayDates).toEqual(['2026-11-01', '2026-11-08', '2026-11-15'])
    expect(r.breakdown.paidUnits).toBe(17)
    expect(r.baseEarned).toBe(10200)
  })

  it('keeps the old working-day formula when the policy switch is off', () => {
    const r = computePayroll(
      input({
        today: '2026-11-20',
        policy: { ...policy, pay_sundays_holidays: false },
        days: novWorkingDays.slice(0, 13).map((d) => day(d)),
        leaves: [paidLeave('2026-11-20')],
      }),
    )
    expect(r.breakdown.dayBasis).toBe('working_days')
    expect(r.breakdown.sundays).toBe(0)
    expect(r.baseEarned).toBe(9692) // 18000 / 26 * 14 = 9692.31, paid in whole rupees
  })

  it('pays an unworked weekday holiday once; ignores a holiday on a Sunday', () => {
    const holidays = [
      { holiday_date: '2026-11-10', name: 'Diwali' }, // Tuesday
      { holiday_date: '2026-11-15', name: 'Sunday festival' }, // already a Sunday
    ]
    const days = novWorkingDays.filter((d) => d !== '2026-11-10').map((d) => day(d))
    const r = computePayroll(input({ days, holidays }))
    expect(r.breakdown.holidayList).toEqual([{ date: '2026-11-10', name: 'Diwali' }])
    expect(r.breakdown.sundays).toBe(5)
    expect(r.gross).toBe(18000)
  })

  it('does not double-pay a Sunday or holiday that was actually worked', () => {
    const days = [...novWorkingDays, '2026-11-08'].map((d) => day(d))
    const r = computePayroll(
      input({ days, holidays: [{ holiday_date: '2026-11-10', name: 'Diwali' }] }),
    )
    expect(r.breakdown.sundays).toBe(4)
    expect(r.breakdown.holidays).toBe(0)
    expect(r.breakdown.paidUnits).toBe(30) // 26 worked + 4 Sundays
  })

  it('pays no off days to someone with no attendance and no paid leave', () => {
    const r = computePayroll(input({}))
    expect(r.breakdown.paidUnits).toBe(0)
    expect(r.gross).toBe(0)
  })

  it('does not pay Sundays from before the employee was on record', () => {
    const days = novWorkingDays.filter((d) => d >= '2026-11-16').map((d) => day(d))
    const r = computePayroll(input({ days, joinedOn: '2026-11-16' }))
    expect(r.breakdown.sundayDates).toEqual(['2026-11-22', '2026-11-29'])
  })

  it('applies half / quarter factors, penalties and statutory deductions', () => {
    const r = computePayroll(
      input({
        policy: {
          ...policy,
          pay_sundays_holidays: false,
          late_penalty_per_day: 50,
          planning_penalty_per_day: 100,
          pf_percent: 12,
        },
        monthlyCtc: 26000,
        days: [
          day('2026-11-02'),
          day('2026-11-03', 'half_day'),
          day('2026-11-04', 'quarter_day'),
          { ...day('2026-11-05'), is_late: true },
        ],
        compliantDates: ['2026-11-02', '2026-11-03', '2026-11-04'],
        adjustments: [{ kind: 'incentive', amount: 500 }],
      }),
    )
    expect(r.breakdown.paidUnits).toBe(2.75)
    expect(r.baseEarned).toBe(2750)
    expect(r.gross).toBe(3250)
    expect(r.penalties).toBe(150) // 1 late × 50 + 1 planning gap × 100
    expect(r.pf).toBe(330)
    expect(r.net).toBe(2770)
  })

  it('pays every amount in whole rupees and the payslip still adds up', () => {
    // 31-day month: 20,000 ÷ 31 = 645.16 a day, which never lands on a rupee.
    const worked = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05', '2026-10-06']
    const r = computePayroll({
      month: '2026-10',
      today: '2026-10-07',
      monthlyCtc: 20000,
      policy: { ...policy, pf_percent: 12, tds_percent: 1.5, overtime_rate_per_hour: 95 },
      days: worked.map((work_date) => ({
        work_date,
        status: 'full_day',
        is_late: false,
        overtime_minutes: 7,
      })),
      leaves: [],
      holidays: [],
      compliantDates: worked,
      adjustments: [{ kind: 'incentive', amount: 250.75 }],
    })
    for (const amount of [r.baseEarned, r.overtimePay, r.incentives, r.pf, r.tds, r.gross, r.net]) {
      expect(Number.isInteger(amount)).toBe(true)
    }
    expect(r.baseEarned).toBe(3871) // 20000 × 6 paid days (5 worked + 1 Sunday) ÷ 31 = 3870.97
    expect(r.gross).toBe(r.baseEarned + r.overtimePay + r.incentives + r.increments)
    expect(r.net).toBe(r.gross - r.penalties - r.pf - r.esic - r.professionalTax - r.tds)
  })

  describe("the client's November example (Aarti, 18,000)", () => {
    const full = [2, 3, 4, 5, 6, 11, 12, 13, 14, 16, 17, 19, 20, 21, 23, 24].map(
      (d) => `2026-11-${String(d).padStart(2, '0')}`,
    )
    const aarti = (today: string, over: Partial<PayrollInput> = {}) =>
      input({
        today,
        days: [
          ...full.map((d) => day(d)),
          day('2026-11-25', 'half_day'),
          day('2026-11-26', 'present'),
        ],
        leaves: [paidLeave('2026-11-18')],
        holidays: ['2026-11-07', '2026-11-09', '2026-11-10'].map((holiday_date) => ({
          holiday_date,
          name: 'Diwali',
        })),
        ...over,
      })

    it('on the 26th, with that day still in progress: 24.5 paid days', () => {
      const r = computePayroll(aarti('2026-11-26'))
      expect(r.breakdown.paidUnits).toBe(24.5)
      expect(r.breakdown.perDay).toBe(600) // November has 30 days
      expect(r.net).toBe(14700)
      expect(r.present).toBe(16)
      expect(r.breakdown.inProgressDate).toBe('2026-11-26')
    })

    it('counts the 26th once it is over', () => {
      expect(computePayroll(aarti('2026-11-27')).breakdown.paidUnits).toBe(25.5)
    })
  })

  describe('leave', () => {
    const one = (over: Partial<PayrollInput>) =>
      computePayroll(
        input({ policy: { ...policy, pay_sundays_holidays: false }, ...over }),
      ).breakdown.paidUnits

    it('a quarter leave day pays three quarters', () => {
      expect(one({ days: [day('2026-11-02', 'three_quarter_day')] })).toBe(0.75)
    })
    it('never pays a credited paid quarter leave twice', () => {
      expect(
        one({ days: [day('2026-11-02')], leaves: [paidLeave('2026-11-02', 'quarter_day')] }),
      ).toBe(1)
    })
    it('takes an unpaid quarter leave back out of a credited full day', () => {
      expect(
        one({ days: [day('2026-11-02')], leaves: [paidLeave('2026-11-02', 'quarter_day', false)] }),
      ).toBe(0.75)
    })
    it('adds a paid half leave to a half day an admin corrected, up to one day', () => {
      const days = [{ ...day('2026-11-02', 'half_day'), is_manual: true }]
      expect(one({ days, leaves: [paidLeave('2026-11-02', 'half_day')] })).toBe(1)
    })
    it('does not pay leave on top of a worked day, or leave still in the future', () => {
      expect(one({ days: [day('2026-11-02')], leaves: [paidLeave('2026-11-02')] })).toBe(1)
      expect(one({ today: '2026-11-03', leaves: [paidLeave('2026-11-20')] })).toBe(0)
    })
    it('counts only this month of a leave that crosses months', () => {
      expect(
        one({
          leaves: [
            { start_date: '2026-10-30', end_date: '2026-11-02', duration: 'full_day', is_paid: true },
          ],
        }),
      ).toBe(2)
    })
    it('pays a Sunday inside a paid leave once', () => {
      const r = computePayroll(
        input({
          today: '2026-11-09',
          leaves: [
            { start_date: '2026-11-06', end_date: '2026-11-09', duration: 'full_day', is_paid: true },
          ],
        }),
      )
      expect(r.breakdown.paidUnits).toBe(5) // 6, 7, 9 leave + Sundays 1 and 8
    })
  })

  describe('always 30 days', () => {
    const fixed = { ...policy, month_days_basis: 'fixed_30' }
    const run = (month: string, skip: string[] = []) => {
      const dates = datesOfMonth(month)
      return computePayroll(
        input({
          month,
          today: dates[dates.length - 1],
          policy: fixed,
          days: dates.filter((d) => !isSunday(d) && !skip.includes(d)).map((d) => day(d)),
        }),
      )
    }
    it('pays the full salary for full attendance in 28, 30 and 31-day months', () => {
      for (const m of ['2026-02', '2026-11', '2026-12']) expect(run(m).gross).toBe(18000)
    })
    it('takes exactly one thirtieth off per absent day', () => {
      expect(run('2026-12', ['2026-12-02']).gross).toBe(17400)
      expect(run('2026-02', ['2026-02-03']).gross).toBe(17400)
    })
    it('pays nothing without attendance', () => {
      expect(
        computePayroll(input({ month: '2026-02', today: '2026-02-28', policy: fixed })).gross,
      ).toBe(0)
    })
  })
})
