import { useState } from 'react'
import { useSalaryRunHistory, useEditSalaryRun, type SalaryRun } from './hooks'
import { rupees } from './money'
import { usePeople } from '@/lib/people'
import { formatDateTime } from '@/lib/format'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Textarea } from '@/components/ui/Textarea'

const DAYS = [
  ['present_days', 'Present', 1],
  ['three_quarter_days', 'Quarter leave (¾ paid)', 0.75],
  ['half_days', 'Half', 0.5],
  ['quarter_days', 'Quarter day (¼ paid)', 0.25],
  ['paid_leave_days', 'Paid leave', 1],
  ['sundays', 'Sundays paid', 1],
  ['holidays', 'Holidays paid', 1],
] as const
const EARNINGS = [
  ['overtime_pay', 'Overtime pay'],
  ['incentives', 'Incentives'],
  ['increments', 'Increments'],
] as const
const DEDUCTIONS = [
  ['penalties', 'Penalties'],
  ['pf', 'PF'],
  ['esic', 'ESIC'],
  ['professional_tax', 'Professional tax'],
  ['tds', 'TDS'],
] as const

const num = (v: unknown) => Number(v ?? 0) || 0
const round2 = (v: number) => Math.round(v * 100) / 100

/**
 * Edit a saved payslip (client, 30 Nov). Changing the day counts re-derives
 * paid days and base pay; both can still be typed over. A reason is required
 * and every change is kept in the payslip's history.
 */
export function EditPayslipModal({ run, onClose }: { run: SalaryRun; onClose: () => void }) {
  const edit = useEditSalaryRun()
  const toast = useToast()
  const b = (run.breakdown ?? {}) as Record<string, unknown>
  const raw = run as unknown as Record<string, unknown>
  const start: Record<string, string> = {
    sundays: String(num(b.sundays)),
    holidays: String(num(b.holidays)),
    paid_units: String(num(b.paidUnits)),
    base_earned: String(Math.round(num(run.base_earned))),
  }
  for (const [k] of DAYS) if (!(k in start)) start[k] = String(num(raw[k]))
  for (const [k] of [...EARNINGS, ...DEDUCTIONS]) start[k] = String(Math.round(num(raw[k])))
  const [form, setForm] = useState(start)
  const [reason, setReason] = useState('')

  // The salary and month days this payslip was computed with.
  const monthly = num(b.monthlyCtc)
  const divisor = num(b.divisor)
  const factor = (key: string, fallback: number) =>
    key === 'half_days' && b.halfFactor != null
      ? num(b.halfFactor)
      : key === 'quarter_days' && b.quarterFactor != null
        ? num(b.quarterFactor)
        : key === 'three_quarter_days' && b.threeQuarterFactor != null
          ? num(b.threeQuarterFactor)
          : fallback

  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const baseFor = (units: number) => (divisor > 0 ? String(Math.round((monthly * units) / divisor)) : null)
  const setDay = (key: string, value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value }
      // Only the days that changed move the total, so any leave or month
      // adjustment already in it is kept.
      const def = DAYS.find(([k]) => k === key)!
      const units = round2(
        Math.max(0, num(f.paid_units) + (num(value) - num(f[key])) * factor(key, def[2])),
      )
      next.paid_units = String(units)
      const base = baseFor(units)
      if (base !== null) next.base_earned = base
      return next
    })
  const setUnits = (value: string) =>
    setForm((f) => ({ ...f, paid_units: value, base_earned: baseFor(num(value)) ?? f.base_earned }))

  const gross = num(form.base_earned) + EARNINGS.reduce((s, [k]) => s + num(form[k]), 0)
  const net = gross - DEDUCTIONS.reduce((s, [k]) => s + num(form[k]), 0)
  const changed = Object.keys(form).filter((k) => num(form[k]) !== num(start[k]))
  const invalid = Object.values(form).some((v) => v.trim() === '' || Number.isNaN(Number(v)) || Number(v) < 0)

  const field = (key: string, label: string, onChange: (v: string) => void, step = '0.25') => (
    <div key={key}>
      <Label htmlFor={`ps-${key}`} className="text-xs">
        {label}
      </Label>
      <Input
        id={`ps-${key}`}
        data-testid={`payslip-${key}`}
        type="number"
        min={0}
        step={step}
        value={form[key]}
        onChange={(e) => onChange(e.target.value)}
        className="h-9"
      />
    </div>
  )

  return (
    <Modal open onClose={onClose} title="Edit payslip" testid="edit-payslip-modal" size="wide">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          edit.mutate(
            {
              run,
              values: Object.fromEntries(changed.map((k) => [k, Number(form[k])])),
              reason,
            },
            {
              onSuccess: () => {
                toast.success('Payslip updated', 'The change and its reason are in the history.')
                onClose()
              },
              onError: (err) => toast.error('Could not save', (err as Error).message),
            },
          )
        }}
      >
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">Days</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {DAYS.map(([k, label]) => field(k, label, (v) => setDay(k, v)))}
            {field('paid_units', 'Total paid days', setUnits)}
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">Earnings (₹)</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {field('base_earned', 'Base earned', (v) => set('base_earned', v), '1')}
            {EARNINGS.map(([k, label]) => field(k, label, (v) => set(k, v), '1'))}
          </div>
          {divisor > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              Base = {rupees(monthly)} × paid days ÷ {divisor}. You can type over it.
            </p>
          )}
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">Deductions (₹)</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {DEDUCTIONS.map(([k, label]) => field(k, label, (v) => set(k, v), '1'))}
          </div>
        </div>
        <div className="flex flex-wrap gap-6 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span>
            Gross <b data-testid="payslip-gross">{rupees(gross)}</b>
          </span>
          <span className="text-emerald-700">
            Net <b data-testid="payslip-net">{rupees(net)}</b>
          </span>
        </div>
        <div>
          <Label htmlFor="ps-reason">Reason</Label>
          <Textarea
            id="ps-reason"
            data-testid="payslip-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="save-payslip"
            loading={edit.isPending}
            disabled={changed.length === 0 || invalid || !reason.trim()}
          >
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}

const LABELS: Record<string, string> = {
  present_days: 'Present',
  three_quarter_days: 'Quarter leave',
  half_days: 'Half',
  quarter_days: 'Quarter day',
  absent_days: 'Absent',
  paid_leave_days: 'Paid leave',
  base_earned: 'Base',
  overtime_pay: 'Overtime',
  incentives: 'Incentives',
  increments: 'Increments',
  penalties: 'Penalties',
  pf: 'PF',
  esic: 'ESIC',
  professional_tax: 'Prof. tax',
  tds: 'TDS',
  gross: 'Gross',
  net: 'Net',
}

export function PayslipHistoryModal({ run, onClose }: { run: SalaryRun; onClose: () => void }) {
  const { data: rows = [], isLoading, isError } = useSalaryRunHistory(run.id)
  const { data: people = [] } = usePeople()
  const who = (id: string | null) => people.find((p) => p.id === id)?.full_name || '—'
  return (
    <Modal open onClose={onClose} title="Payslip history" testid="payslip-history-modal" size="wide">
      {isLoading ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : isError ? (
        <p className="text-sm text-red-600">Could not load the history.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-400">No changes recorded since this payslip was created.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {rows.map((h) => {
            const before = h.before_data
            const after = h.after_data
            const diffs = Object.keys(LABELS).filter((k) => num(before[k]) !== num(after[k]))
            return (
              <li key={h.id} className="py-2" data-testid="payslip-history-row">
                <p className="text-xs text-slate-500">
                  {formatDateTime(h.changed_at)} · {who(h.changed_by)} ·{' '}
                  {h.action === 'edit' ? 'Edited' : 'Recalculated'}
                </p>
                {h.reason && <p className="text-slate-800">{h.reason}</p>}
                <p className="text-xs text-slate-600">
                  {diffs.length
                    ? diffs.map((k) => `${LABELS[k]}: ${num(before[k])} → ${num(after[k])}`).join(' · ')
                    : 'Working details changed; amounts are the same.'}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
