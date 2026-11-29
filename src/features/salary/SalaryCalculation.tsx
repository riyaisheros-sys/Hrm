import { useSalaryPolicy, useUpdateSalaryPolicy, type SalaryRun } from './hooks'
import { useToast } from '@/components/ui/toast-context'
import { formatDate } from '@/lib/format'
import { rupees as money } from './money'

const n = (v: unknown) => Number(v ?? 0) || 0

/**
 * Step-by-step working behind a computed payslip, so the admin can re-derive
 * every figure by hand: per-day rate, each kind of paid day, earnings, then
 * each deduction. Reads the `breakdown` the calculate-salary function stores
 * with the run — nothing is recomputed in the browser.
 */
export function SalaryCalculation({ run }: { run: SalaryRun }) {
  const b = (run.breakdown ?? {}) as Record<string, unknown>
  const isV2 = n(b.version) >= 2

  if (!isV2) {
    // Runs computed before the Sundays / holidays update only stored totals.
    return (
      <div
        data-testid="salary-calculation"
        className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
      >
        <p className="font-medium text-slate-800">How this salary is calculated</p>
        <p className="mt-1 text-slate-600">
          {n(b.paidUnits)} paid days = base earned {money(run.base_earned)}.
        </p>
        <p className="mt-1 text-xs text-amber-700">
          This payslip was computed with the earlier formula (Sundays and holidays not counted).
          Click Compute again to see the full step-by-step working.
        </p>
      </div>
    )
  }

  const calendar = b.dayBasis !== 'working_days'
  // Anything in the total that is not one of the listed day kinds: a 30-day
  // month, the cap, or a hand edit.
  const edited = !!(run as unknown as { is_manual?: boolean }).is_manual
  const sundayDates = Array.isArray(b.sundayDates) ? (b.sundayDates as string[]) : []
  const holidayList = Array.isArray(b.holidayList)
    ? (b.holidayList as Array<{ date: string; name: string }>)
    : []

  // The saved columns win over the calculation, so a hand edit shows as edited.
  const present = n(run.present_days ?? b.present)
  const threeQuarter = n(
    (run as unknown as { three_quarter_days?: number }).three_quarter_days ?? b.threeQuarter,
  )
  const half = n(run.half_days ?? b.half)
  const quarter = n(run.quarter_days ?? b.quarter)
  const paidLeave = n(run.paid_leave_days ?? b.paidLeaveDays)

  const paidDayLines: Array<{ label: string; detail: string; units: number }> = [
    { label: 'Present days', detail: `${present} × 1`, units: present },
    ...(threeQuarter
      ? [
          {
            label: 'Quarter leave days',
            detail: `${threeQuarter} × ${n(b.threeQuarterFactor) || 0.75}`,
            units: threeQuarter * (n(b.threeQuarterFactor) || 0.75),
          },
        ]
      : []),
    {
      label: 'Half days',
      detail: `${half} × ${n(b.halfFactor)}`,
      units: half * n(b.halfFactor),
    },
    {
      label: 'Quarter days',
      detail: `${quarter} × ${n(b.quarterFactor)}`,
      units: quarter * n(b.quarterFactor),
    },
    { label: 'Paid leave', detail: `${paidLeave} × 1`, units: paidLeave },
    {
      label: 'Sundays',
      detail: sundayDates.length
        ? sundayDates.map((d) => formatDate(d)).join(', ')
        : calendar
          ? 'none counted'
          : 'not paid (switch is off)',
      units: n(b.sundays),
    },
    {
      label: 'Holidays',
      detail: holidayList.length
        ? holidayList.map((h) => `${h.name} (${formatDate(h.date)})`).join(', ')
        : calendar
          ? 'none in this period'
          : 'not paid (switch is off)',
      units: n(b.holidays),
    },
  ]

  if (n(b.unpaidPartialDays) > 0)
    paidDayLines.push({
      label: 'Unpaid quarter / half leave',
      detail: 'taken back out',
      units: -n(b.unpaidPartialDays),
    })
  const listed = paidDayLines.reduce((sum, line) => sum + line.units, 0)
  const rest = Math.round((n(b.paidUnits) - listed) * 100) / 100
  if (rest !== 0)
    paidDayLines.push({
      label: edited ? 'Adjusted by hand' : 'Month adjustment',
      detail: edited ? '' : b.dayBasis === 'fixed_30' ? 'every month counts as 30 days' : 'limit',
      units: rest,
    })

  return (
    <div
      data-testid="salary-calculation"
      className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
    >
      <p className="font-medium text-slate-800">How this salary is calculated</p>

      <Step no={1} title="Per-day rate">
        <Row
          label={
            calendar
              ? `Monthly salary ÷ ${n(b.divisor)} ${b.dayBasis === 'fixed_30' ? 'days (always 30)' : 'days in the month'}`
              : `Monthly salary ÷ ${n(b.divisor)} working days`
          }
          value={`${money(b.monthlyCtc)} ÷ ${n(b.divisor)} ${
            Number.isInteger(n(b.perDay)) ? '=' : '≈'
          } ${money(b.perDay)}`}
          testid="calc-per-day"
        />
      </Step>

      <Step
        no={2}
        title={`Paid days${b.countedUpTo ? ` (counted up to ${formatDate(String(b.countedUpTo))})` : ''}`}
      >
        {paidDayLines.map((line) => (
          <Row
            key={line.label}
            label={line.label}
            hint={line.detail}
            value={String(Math.round(line.units * 100) / 100)}
          />
        ))}
        {!!b.inProgressDate && (
          <Row
            label={`${formatDate(String(b.inProgressDate))} is still in progress`}
            hint="counted after punch-out"
            value="0"
          />
        )}
        <Row label="Total paid days" value={String(n(b.paidUnits))} strong testid="calc-paid-days" />
      </Step>

      <Step no={3} title="Earnings">
        <Row
          label="Base earned"
          hint={
            edited
              ? 'edited by hand'
              : `${money(b.monthlyCtc)} × ${n(b.paidUnits)} paid days ÷ ${n(b.divisor)}`
          }
          value={money(run.base_earned ?? b.baseEarned)}
          testid="calc-base"
        />
        <Row
          label="Overtime"
          hint={`${n(b.overtimeMinutes)} min × ${money(b.overtimeRate)} per hour`}
          value={money(run.overtime_pay ?? b.overtimePay)}
        />
        <Row label="Incentives" value={money(run.incentives ?? b.incentives)} />
        <Row label="Increments" value={money(run.increments ?? b.increments)} />
        <Row label="Gross" value={money(run.gross ?? b.gross)} strong />
      </Step>

      <Step no={4} title="Deductions">
        <Row
          label="Late penalty"
          hint={`${n(b.lateCount)} late × ${money(b.latePenaltyPerDay)}`}
          value={money(b.latePenalty)}
        />
        <Row
          label="Planning penalty"
          hint={`${n(b.nonCompliant)} gap day(s) × ${money(b.planningPenaltyPerDay)}`}
          value={money(b.planningPenalty)}
        />
        <Row label="Other penalties" value={money(run.penalties == null ? b.adjPenalty : n(run.penalties) - n(b.latePenalty) - n(b.planningPenalty))} />
        <Row label="PF" hint={`${n(b.pfPercent)}% of base earned`} value={money(run.pf ?? b.pf)} />
        <Row label="ESIC" hint={`${n(b.esicPercent)}% of gross`} value={money(run.esic ?? b.esic)} />
        <Row label="Professional tax" value={money(run.professional_tax ?? b.professionalTax)} />
        <Row label="TDS" hint={`${n(b.tdsPercent)}% of gross`} value={money(run.tds ?? b.tds)} />
      </Step>

      <div className="flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2">
        <span className="font-semibold text-emerald-800">Net = Gross − Deductions</span>
        <span className="text-base font-bold text-emerald-800" data-testid="calc-net">
          {money(run.net ?? b.net)}
        </span>
      </div>
    </div>
  )
}

function Step({ no, title, children }: { no: number; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {no}. {title}
      </p>
      <div className="rounded-md border border-slate-200 bg-white px-3 py-1">{children}</div>
    </div>
  )
}

function Row({
  label,
  hint,
  value,
  strong,
  testid,
}: {
  label: string
  hint?: string
  value: string
  strong?: boolean
  testid?: string
}) {
  return (
    <div
      className={
        'flex items-start justify-between gap-4 border-b border-slate-100 py-1 last:border-b-0 ' +
        (strong ? 'font-semibold text-slate-900' : 'text-slate-700')
      }
    >
      <span>
        {label}
        {hint && <span className="ml-2 text-xs font-normal text-slate-400">{hint}</span>}
      </span>
      <span className="whitespace-nowrap tabular-nums" data-testid={testid}>
        {value}
      </span>
    </div>
  )
}

/**
 * Org-wide switch for paying Sundays and holidays. Changing it only affects
 * payslips computed afterwards — existing runs keep their stored figures
 * until Compute is clicked again.
 */
export function SundayHolidaySwitch({
  canManage,
  onChanged,
}: {
  canManage: boolean
  /** Called after the switch is saved, so the open payslip can be recomputed. */
  onChanged?: () => void
}) {
  const { data: policy } = useSalaryPolicy()
  const update = useUpdateSalaryPolicy()
  const toast = useToast()
  if (!policy) return null
  // Column may not exist yet on a database that has not run the migration.
  const supported = 'pay_sundays_holidays' in policy
  const on = supported ? policy.pay_sundays_holidays !== false : false
  const basis = (policy as unknown as { month_days_basis?: string }).month_days_basis
  const fixed30 = basis === 'fixed_30'

  return (
    <div className="space-y-2">
    <label
      className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
      data-testid="sunday-holiday-switch"
    >
      <input
        type="checkbox"
        className="accent-brand-600 mt-0.5"
        checked={on}
        disabled={!canManage || !supported || update.isPending}
        onChange={(e) =>
          update.mutate(
            { pay_sundays_holidays: e.target.checked },
            {
              onSuccess: () => {
                toast.success(
                  'Salary policy updated',
                  onChanged
                    ? 'This payslip is recalculated now; compute other payslips again to apply it.'
                    : 'Click Compute to apply it to a payslip.',
                )
                onChanged?.()
              },
              onError: (err) => toast.error('Could not update policy', (err as Error).message),
            },
          )
        }
      />
      <span>
        <span className="font-medium text-slate-800">Pay Sundays and holidays</span>
        <span className="block text-xs text-slate-500">
          {on
            ? `On — a day is worth salary ÷ ${fixed30 ? '30' : 'the days in the month'}; Sundays, holidays and paid leave count as paid days.`
            : supported
              ? `Off — a day is worth salary ÷ ${policy.working_days_per_month} working days; Sundays and holidays are not paid.`
              : 'Not available yet — the database update for this option has not been applied.'}
        </span>
      </span>
    </label>
    {basis && on && (
      <label className="flex items-center gap-2 text-xs text-slate-600">
        Month days
        <select
          data-testid="month-days-basis"
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
          value={basis}
          disabled={!canManage || update.isPending}
          onChange={(e) =>
            update.mutate({ month_days_basis: e.target.value } as never, {
              onSuccess: () => {
                toast.success('Month days updated', 'Compute other payslips again to apply it.')
                onChanged?.()
              },
              onError: (err) => toast.error('Could not update policy', (err as Error).message),
            })
          }
        >
          <option value="actual">Actual (28 / 29 / 30 / 31)</option>
          <option value="fixed_30">Always 30</option>
        </select>
      </label>
    )}
    </div>
  )
}
