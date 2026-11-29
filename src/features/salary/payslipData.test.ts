import { describe, expect, it } from 'vitest'
import { earningLines, lopDays, maskAccount, payslipSettings, rupeesInWords } from './payslipData'

const heads = [
  { label: 'Basic', kind: 'earning' as const, amount: 9000 },
  { label: 'HRA', kind: 'earning' as const, amount: 6000 },
  { label: 'Special', kind: 'earning' as const, amount: 3000 },
  { label: 'PF', kind: 'deduction' as const, amount: 500 },
]
const base = { monthlySalary: 18000, components: heads, overtime: 0, incentives: 0, increments: 0 }

describe('salary slip', () => {
  it('splits base pay over the heads and always adds up', () => {
    for (const baseEarned of [14700, 17100, 18000, 13333, 1, 0]) {
      const lines = earningLines({ ...base, baseEarned })
      expect(lines.map((l) => l.label)).toEqual(['Basic', 'HRA', 'Special'])
      expect(lines.reduce((s, l) => s + l.earned, 0)).toBe(baseEarned)
    }
    expect(earningLines({ ...base, baseEarned: 14700 })[0].earned).toBe(7350)
  })
  it('shows one line when the salary changed since', () => {
    expect(earningLines({ ...base, monthlySalary: 20000, baseEarned: 10000 })).toEqual([
      { label: 'Basic salary', monthly: 20000, earned: 10000 },
    ])
  })
  it('counts loss of pay only among counted days', () => {
    const b = { version: 3, daysInMonth: 30, dayBasis: 'calendar' }
    expect(lopDays({ ...b, countedUpTo: '2026-11-26', inProgressDate: '2026-11-26', paidUnits: 24.5 })).toBe(0.5)
    expect(lopDays({ ...b, countedUpTo: '2026-11-30', paidUnits: 28 })).toBe(2)
    expect(lopDays({ version: 3, daysInMonth: 31, dayBasis: 'fixed_30', countedUpTo: '2026-12-31', paidUnits: 29 })).toBe(1)
    expect(lopDays({ paidUnits: 14 })).toBeNull()
  })
  it('writes rupees in words', () => {
    expect(rupeesInWords(14700)).toBe('Rupees Fourteen Thousand Seven Hundred Only')
    expect(rupeesInWords(100005)).toBe('Rupees One Lakh Five Only')
    expect(rupeesInWords(23456789)).toBe(
      'Rupees Two Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine Only',
    )
    expect(rupeesInWords(0)).toBe('Rupees Zero Only')
    expect(rupeesInWords(-120)).toBe('Minus Rupees One Hundred Twenty Only')
  })
  it('fills missing settings and masks the account', () => {
    const s = payslipSettings({ fields: { pan: false }, accent: 'red' }, 'Acme')
    expect(s.company_name).toBe('Acme')
    expect(s.fields.pan).toBe(false)
    expect(s.fields.code).toBe(true)
    expect(s.sections.signature).toBe(false)
    expect(s.accent).toBe('#1e3a8a')
    expect(maskAccount('123456789012')).toBe('XXXXXXXX9012')
  })
})
