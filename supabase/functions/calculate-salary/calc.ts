// Pure payroll math — no Deno / Supabase imports, so the same file is used by
// the edge function and by the unit tests in src/.

export interface PayrollPolicy {
  working_days_per_month: number
  half_day_factor: number
  quarter_day_factor: number
  paid_leave_paid: boolean
  late_penalty_per_day: number
  overtime_rate_per_hour: number
  planning_penalty_per_day: number
  pf_percent?: number | null
  esic_percent?: number | null
  professional_tax?: number | null
  tds_percent?: number | null
  /** Pay Sundays and holidays (calendar-day basis). Missing = on. */
  pay_sundays_holidays?: boolean | null
  /** Pay for a quarter leave day (a quarter off). Missing = 0.75. */
  three_quarter_day_factor?: number | null
  /** 'actual' = days in that month; 'fixed_30' = every month counts as 30 days. */
  month_days_basis?: string | null
}

export interface PayrollInput {
  /** YYYY-MM */
  month: string
  /** Today in the office timezone, YYYY-MM-DD. Off days after it are not counted yet. */
  today: string
  monthlyCtc: number
  policy: PayrollPolicy
  days: Array<{
    status: string
    is_late: boolean | null
    overtime_minutes: number | null
    work_date: string
    /** Corrected by an admin: its status already says everything. */
    is_manual?: boolean | null
  }>
  /** Approved, not deleted leave that touches the month. */
  leaves: Array<{
    start_date: string
    end_date: string
    duration: string | null
    is_paid: boolean
  }>
  holidays: Array<{ holiday_date: string; name: string }>
  /** Dates whose planning was complete (or admin-unlocked). */
  compliantDates: string[]
  adjustments: Array<{ kind: string; amount: number }>
  /** Employee's first day on record (YYYY-MM-DD). Off days before it are not paid. */
  joinedOn?: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100
// Every amount of money is paid in whole rupees (client rule, 20 Nov): each
// line is rounded to the nearest rupee, and totals are sums of rounded lines,
// so the payslip always adds up exactly.
const rupee = (n: number) => Math.round(n)
const num = (n: unknown) => Number(n ?? 0) || 0
const WORKED = new Set(['full_day', 'present', 'three_quarter_day', 'half_day', 'quarter_day'])

function sumKind(rows: Array<{ kind: string; amount: number }>, kind: string) {
  return rows.filter((r) => r.kind === kind).reduce((s, r) => s + num(r.amount), 0)
}

/** Every date of the month as YYYY-MM-DD (UTC math, so no timezone drift). */
export function datesOfMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from(
    { length: count },
    (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
  )
}

const isSunday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 0

export function computePayroll(input: PayrollInput) {
  const { policy, adjustments } = input
  const monthDates = datesOfMonth(input.month)
  const daysInMonth = monthDates.length

  const halfFactor = num(policy.half_day_factor)
  const quarterFactor = num(policy.quarter_day_factor)
  const threeQuarterFactor =
    policy.three_quarter_day_factor == null ? 0.75 : num(policy.three_quarter_day_factor)
  const factorOf: Record<string, number> = {
    full_day: 1,
    present: 1,
    three_quarter_day: threeQuarterFactor,
    half_day: halfFactor,
    quarter_day: quarterFactor,
  }

  // A day still in progress (punched in, not out) is not counted until it ends.
  const inProgressDate =
    input.days.find((d) => d.work_date === input.today && d.status === 'present')?.work_date ?? null
  const days = input.days.filter((d) => d.work_date !== inProgressDate)

  const present = days.filter((d) => d.status === 'full_day' || d.status === 'present').length
  const threeQuarter = days.filter((d) => d.status === 'three_quarter_day').length
  const half = days.filter((d) => d.status === 'half_day').length
  const quarter = days.filter((d) => d.status === 'quarter_day').length
  const absent = days.filter((d) => d.status === 'absent').length
  const lateCount = days.filter((d) => d.is_late).length
  const overtimeMinutes = days.reduce((sum, d) => sum + num(d.overtime_minutes), 0)

  const payOff = policy.pay_sundays_holidays !== false
  const workedDates = new Set(days.filter((d) => WORKED.has(d.status)).map((d) => d.work_date))
  const dayByDate = new Map(days.map((d) => [d.work_date, d]))
  const holidayByDate = new Map(input.holidays.map((h) => [h.holiday_date, h.name]))
  const offAllowed = (date: string) =>
    payOff && (!input.joinedOn || date >= input.joinedOn) && date <= input.today
  const isOff = (date: string) => isSunday(date) || holidayByDate.has(date)

  // Every date of the month so far is valued once, so nothing can be paid twice.
  let workedUnits = 0
  let paidLeaveDays = 0
  let unpaidPartialDays = 0
  const sundayDates: string[] = []
  const holidayList: Array<{ date: string; name: string }> = []
  for (const date of monthDates) {
    if (date > input.today || date === inProgressDate) continue
    const row = dayByDate.get(date)
    const worked = row && workedDates.has(date) ? (factorOf[row.status] ?? 0) : 0
    let fullPaid = false
    let partialPaid = 0
    let partialUnpaid = 0
    for (const leave of input.leaves) {
      if (date < leave.start_date || date > leave.end_date) continue
      const part = leave.duration === 'half_day' ? 0.5 : leave.duration === 'quarter_day' ? 0.25 : 1
      const paid = leave.is_paid && policy.paid_leave_paid
      if (part === 1) fullPaid = fullPaid || paid
      else if (paid) partialPaid += part
      else partialUnpaid += part
    }
    if (worked > 0) {
      workedUnits += worked
      if (row!.is_manual) {
        // A corrected day carries no leave credit: add the paid part here.
        paidLeaveDays += Math.min(partialPaid, 1 - worked)
      } else {
        // Attendance already credited the leave; take the unpaid part back out.
        unpaidPartialDays += Math.min(partialUnpaid, worked)
      }
    } else if (offAllowed(date) && isOff(date)) {
      if (isSunday(date)) sundayDates.push(date)
      else holidayList.push({ date, name: holidayByDate.get(date) || 'Holiday' })
    } else if (fullPaid) {
      paidLeaveDays += 1
    } else {
      paidLeaveDays += Math.min(partialPaid, 1)
    }
  }
  // Someone with no attendance and no paid leave in the month earns no off days.
  if (workedUnits + paidLeaveDays <= 0) {
    sundayDates.length = 0
    holidayList.length = 0
  }
  const sundays = sundayDates.length
  const holidays = holidayList.length
  const countedUnits = workedUnits + paidLeaveDays + sundays + holidays - unpaidPartialDays

  // Per-day rate ------------------------------------------------------------
  // Paying off days only adds up to the monthly salary if a day is worth
  // salary / the days the month is counted as.
  const fixed30 = payOff && policy.month_days_basis === 'fixed_30'
  const dayBasis: 'calendar' | 'fixed_30' | 'working_days' = !payOff
    ? 'working_days'
    : fixed30
      ? 'fixed_30'
      : 'calendar'
  const divisor = !payOff ? num(policy.working_days_per_month) : fixed30 ? 30 : daysInMonth
  const perDay = divisor > 0 ? input.monthlyCtc / divisor : 0

  let paidUnits = Math.max(0, countedUnits)
  const monthComplete = input.today >= monthDates[daysInMonth - 1]
  if (fixed30 && monthComplete && paidUnits > 0) {
    // Always a 30-day month: salary minus the days that were not earned.
    paidUnits = Math.min(30, Math.max(0, 30 - (daysInMonth - paidUnits)))
  } else if (payOff) {
    paidUnits = Math.min(paidUnits, divisor)
  }

  const compliant = new Set(input.compliantDates)
  const nonCompliant = [...workedDates].filter((d) => !compliant.has(d)).length

  const baseEarned = rupee(perDay * paidUnits)
  const overtimeRate = num(policy.overtime_rate_per_hour)
  const overtimePay = rupee((overtimeMinutes / 60) * overtimeRate)
  const latePenaltyPerDay = num(policy.late_penalty_per_day)
  const latePenalty = rupee(lateCount * latePenaltyPerDay)
  const planningPenaltyPerDay = num(policy.planning_penalty_per_day)
  const planningPenalty = rupee(nonCompliant * planningPenaltyPerDay)
  const incentives = rupee(sumKind(adjustments, 'incentive'))
  const increments = rupee(sumKind(adjustments, 'increment'))
  const adjPenalty = rupee(sumKind(adjustments, 'penalty'))
  const penalties = rupee(adjPenalty + latePenalty + planningPenalty)
  const gross = rupee(baseEarned + overtimePay + incentives + increments)

  const pfPercent = num(policy.pf_percent)
  const esicPercent = num(policy.esic_percent)
  const tdsPercent = num(policy.tds_percent)
  const pf = rupee((baseEarned * pfPercent) / 100)
  const esic = rupee((gross * esicPercent) / 100)
  const professionalTax = rupee(num(policy.professional_tax))
  const tds = rupee((gross * tdsPercent) / 100)
  const statutory = rupee(pf + esic + professionalTax + tds)
  const net = rupee(gross - penalties - statutory)

  return {
    present,
    threeQuarter,
    half,
    quarter,
    absent,
    lateCount,
    overtimeMinutes,
    paidLeaveDays,
    nonCompliant,
    baseEarned,
    overtimePay,
    incentives,
    increments,
    penalties,
    pf,
    esic,
    professionalTax,
    tds,
    gross,
    net,
    /** Everything the admin needs to re-derive the figure by hand. */
    breakdown: {
      version: 3,
      monthlyCtc: round2(input.monthlyCtc),
      dayBasis,
      divisor,
      daysInMonth,
      countedUpTo: input.today < monthDates[daysInMonth - 1] ? input.today : monthDates[daysInMonth - 1],
      perDay: round2(perDay),
      present,
      threeQuarter,
      threeQuarterFactor,
      half,
      halfFactor,
      quarter,
      quarterFactor,
      paidLeaveDays,
      unpaidPartialDays,
      inProgressDate,
      monthDayAdjustment: round2(paidUnits - countedUnits),
      sundays,
      sundayDates,
      holidays,
      holidayList,
      paidUnits: round2(paidUnits),
      baseEarned,
      overtimeMinutes,
      overtimeRate,
      overtimePay,
      lateCount,
      latePenaltyPerDay,
      latePenalty,
      nonCompliant,
      planningPenaltyPerDay,
      planningPenalty,
      adjPenalty,
      incentives,
      increments,
      pfPercent,
      pf,
      esicPercent,
      esic,
      professionalTax,
      tdsPercent,
      tds,
      statutory,
      gross,
      net,
    },
  }
}
