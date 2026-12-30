import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  DURATION_FACTOR,
  DURATION_LABEL,
  useApplyLeave,
  useApplySplitLeave,
  useHolidays,
  useCancelLeave,
  useDeleteLeaveRequest,
  useLeaveRealtime,
  useLeaveTypes,
  useMyBalances,
  useMyLeaveRequests,
  type LeaveDuration,
} from './hooks'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import type { LeaveRequestRow } from './hooks'
import { splitLeave, workingDates } from './split'
import {
  dayCount,
  defaultLeaveOption,
  leaveOptions,
  leaveWaiting,
  leaveYear,
} from './availability'
import { EditLeaveModal } from './EditLeaveModal'
import { formatDate } from '@/lib/format'
import { ModulePolicyLink } from '@/features/policy/PolicyParts'

const STATUS_TONE = {
  pending: 'amber',
  approved: 'green',
  rejected: 'red',
  cancelled: 'slate',
} as const

export function LeavePage() {
  useLeaveRealtime()
  const { data: balances = [] } = useMyBalances()
  const { data: requests = [], isLoading } = useMyLeaveRequests()
  const cancel = useCancelLeave()
  const remove = useDeleteLeaveRequest()
  const toast = useToast()
  const [applyOpen, setApplyOpen] = useState(false)
  const [deleting, setDeleting] = useState<LeaveRequestRow | null>(null)
  const [editing, setEditing] = useState<LeaveRequestRow | null>(null)

  const totalAllocated = balances.reduce((s, b) => s + Number(b.allocated), 0)
  const totalUsed = balances.reduce((s, b) => s + Number(b.used), 0)
  const totalRemaining = totalAllocated - totalUsed
  const pendingCount = requests.filter((r) => r.status === 'pending').length
  const approvedCount = requests.filter((r) => r.status === 'approved').length

  return (
    <div data-testid="leave-page">
      <PageHeader
        title="Leave"
        description="Apply for leave and track your balances and requests."
        actions={
          <Button data-testid="apply-leave-button" onClick={() => setApplyOpen(true)}>
            <Plus className="size-4" /> Apply for leave
          </Button>
        }
      />
      <ModulePolicyLink module="leave" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="leave-insights">
        {[
          { label: 'Total entitled', value: totalAllocated, tone: 'text-slate-900' },
          { label: 'Used', value: totalUsed, tone: 'text-amber-600' },
          { label: 'Remaining', value: totalRemaining, tone: 'text-emerald-600', testid: 'leave-remaining-total' },
          { label: 'Approved', value: approvedCount, tone: 'text-slate-900' },
          { label: 'Pending', value: pendingCount, tone: 'text-slate-900' },
        ].map((s) => (
          <Card key={s.label}>
            <CardBody>
              <p className="text-sm font-medium text-slate-500">{s.label}</p>
              <p className={`mt-1 text-2xl font-bold ${s.tone}`} data-testid={s.testid}>
                {s.value}
              </p>
            </CardBody>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-slate-700">Balance by leave type</h2>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => (
          <Card key={b.id} data-testid={`balance-${b.leave_type?.name}`}>
            <CardBody>
              <p className="text-sm font-medium text-slate-500">{b.leave_type?.name}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {Number(b.allocated) - Number(b.used)}
                <span className="text-sm font-normal text-slate-400"> left</span>
              </p>
              <p className="text-xs text-slate-400">
                Used {b.used} of {b.allocated}
              </p>
            </CardBody>
          </Card>
        ))}
      </div>

      {!isLoading && requests.length === 0 ? (
        <EmptyState title="No leave requests yet" testid="leave-empty" />
      ) : (
        <Table data-testid="my-leave-table">
          <Thead>
            <tr>
              <Th>Type</Th>
              <Th>From</Th>
              <Th>To</Th>
              <Th>Duration</Th>
              <Th>Days</Th>
              <Th>Status</Th>
              <Th>Admin remark</Th>
              <Th className="w-px" />
            </tr>
          </Thead>
          <Tbody>
            {requests.map((r) => (
              <tr key={r.id} data-testid="leave-row">
                <Td className="font-medium text-slate-900">{r.leave_type?.name}</Td>
                <Td>{r.start_date}</Td>
                <Td>{r.end_date}</Td>
                <Td data-testid="leave-duration">
                  {DURATION_LABEL[(r.duration as LeaveDuration) ?? 'full_day'] ?? 'Full day'}
                </Td>
                <Td>{r.days}</Td>
                <Td>
                  <Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE]} data-testid="leave-status">
                    {r.status}
                  </Badge>
                </Td>
                <Td className="max-w-xs text-xs text-slate-500" data-testid="leave-admin-remark">
                  {r.admin_remarks || r.decision_remarks || <span className="text-slate-300">—</span>}
                </Td>
                <Td>
                  <div className="flex items-center gap-2">
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        data-testid="edit-leave"
                        aria-label="Edit leave request"
                        className="rounded p-1 text-slate-400 hover:text-brand-600"
                        onClick={() => setEditing(r)}
                      >
                        <Pencil className="size-4" />
                      </button>
                    )}
                    {r.status === 'pending' && (
                      <button
                        data-testid="cancel-leave"
                        className="text-xs font-medium text-slate-500 hover:text-red-600"
                        onClick={() => cancel.mutate(r.id, { onSuccess: () => toast.info('Leave cancelled') })}
                      >
                        Cancel
                      </button>
                    )}
                    {(r.status === 'pending' || r.status === 'cancelled') && (
                      <button
                        data-testid="delete-leave"
                        aria-label="Delete leave request"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setDeleting(r)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </Tbody>
        </Table>
      )}

      {applyOpen && <ApplyModal onClose={() => setApplyOpen(false)} />}
      {editing && <EditLeaveModal request={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete leave request"
          message="Remove this leave request from active records? Its audit information will be retained."
          confirmLabel="Delete request"
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            remove.mutate(
              { id: deleting.id },
              {
                onSuccess: () => {
                  toast.success('Leave request deleted')
                  setDeleting(null)
                },
                onError: (error) => toast.error('Delete failed', (error as Error).message),
              },
            )
          }
        />
      )}
    </div>
  )
}

function ApplyModal({ onClose }: { onClose: () => void }) {
  const { data: types = [] } = useLeaveTypes()
  const apply = useApplyLeave()
  const toast = useToast()
  const [leaveTypeId, setLeaveTypeId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [duration, setDuration] = useState<LeaveDuration>('full_day')
  const [reason, setReason] = useState('')

  const spanDays =
    startDate && endDate && endDate >= startDate
      ? (new Date(endDate).getTime() - new Date(startDate).getTime()) / 86_400_000 + 1
      : 0
  const countedDays = spanDays * DURATION_FACTOR[duration]

  // Part paid, the rest unpaid, in one application.
  const applySplit = useApplySplitLeave()
  // Balances of the year the leave starts in (this year until a date is picked).
  const year = leaveYear(startDate)
  const { data: balances = [], isPending: balancesLoading } = useMyBalances(year)
  const { data: requests = [], isPending: requestsLoading } = useMyLeaveRequests()
  const { data: holidays = [], isLoading: holidaysLoading } = useHolidays()
  const [split, setSplit] = useState(false)
  const [paidDays, setPaidDays] = useState('1')
  const checking = balancesLoading || requestsLoading
  // Only types the employee can use: paid ones with days left, and unpaid ones
  // (client, 30 Dec). With no paid days left, Unpaid is the only choice and is
  // selected. The database applies the same rule when the request is saved.
  const options = leaveOptions(types, year, balances, requests)
  const chosen = options.find((o) => o.type.id === leaveTypeId) ?? defaultLeaveOption(options)
  const type = chosen?.type
  const left = chosen?.left ?? 0
  const unpaidType = options.find((o) => !o.type.is_paid)?.type
  const hasPaidTypes = types.some(
    (t) => t.is_paid && (t as { is_active?: boolean }).is_active !== false,
  )
  const onlyUnpaid = !checking && hasPaidTypes && !options.some((o) => o.type.is_paid)
  const paidSetUpForYear = balances.some(
    (b) => Number(b.allocated) > 0 && types.find((t) => t.id === b.leave_type_id)?.is_paid,
  )
  const offDates = new Set(holidays.map((h) => h.holiday_date))
  const working = workingDates(startDate, endDate, offDates)
  const waiting = type?.is_paid ? leaveWaiting(type.id, year, requests) : 0
  const overBalance = !!type?.is_paid && countedDays > left
  const canSplit =
    !!type?.is_paid &&
    !!unpaidType &&
    duration === 'full_day' &&
    working.length > 1 &&
    !holidaysLoading &&
    left >= 1
  const splitting = split && canSplit
  const paidCount = Number(paidDays)
  const paidValid = Number.isInteger(paidCount) && paidCount >= 1 && paidCount < working.length
  const paidOver = splitting && paidValid && paidCount > left
  const parts = splitting && paidValid ? splitLeave(startDate, endDate, paidCount, offDates) : []
  const blocked = checking || !type || (splitting ? !paidValid || paidOver : overBalance)

  return (
    <Modal open onClose={onClose} title="Apply for leave" testid="leave-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!type) return
          if (splitting) {
            if (!paidValid || !unpaidType) {
              toast.error('Check the paid days', `Enter 1 to ${working.length - 1}.`)
              return
            }
            if (paidOver) {
              toast.error('Not enough leave left', `You have ${dayCount(left)} of ${type.name} left.`)
              return
            }
            applySplit.mutate(
              {
                reason,
                parts: parts.map((p) => ({
                  leaveTypeId: p.paid ? type.id : unpaidType.id,
                  startDate: p.start,
                  endDate: p.end,
                })),
              },
              {
                onSuccess: () => {
                  toast.success(
                    'Leave applied',
                    `${paidCount} paid and ${working.length - paidCount} unpaid working day(s).`,
                  )
                  onClose()
                },
                onError: (err) => toast.error('Could not apply', (err as Error).message),
              },
            )
            return
          }
          if (overBalance) {
            toast.error('Not enough leave left', `You have ${dayCount(left)} of ${type.name} left.`)
            return
          }
          apply.mutate(
            { leaveTypeId: type.id, startDate, endDate, duration, reason },
            {
              onSuccess: () => {
                toast.success('Leave applied')
                onClose()
              },
              onError: (err) => toast.error('Could not apply', (err as Error).message),
            },
          )
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="leave-type">Type</Label>
            <Select
              id="leave-type"
              data-testid="leave-type-select"
              value={checking ? '' : (type?.id ?? '')}
              disabled={checking || options.length === 0}
              onChange={(e) => setLeaveTypeId(e.target.value)}
            >
              {checking ? (
                <option value="">Checking your balance…</option>
              ) : options.length === 0 ? (
                <option value="">No leave type available</option>
              ) : (
                options.map((o) => (
                  <option key={o.type.id} value={o.type.id}>
                    {o.type.name}
                    {o.left !== null ? ` (${dayCount(o.left)} left)` : ''}
                  </option>
                ))
              )}
            </Select>
          </div>
          <div>
            <Label htmlFor="leave-duration">Duration</Label>
            <Select
              id="leave-duration"
              data-testid="leave-duration-select"
              value={duration}
              onChange={(e) => setDuration(e.target.value as LeaveDuration)}
            >
              {(Object.keys(DURATION_LABEL) as LeaveDuration[]).map((d) => (
                <option key={d} value={d}>
                  {DURATION_LABEL[d]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="leave-start">From</Label>
            <Input id="leave-start" data-testid="leave-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="leave-end">To</Label>
            <Input id="leave-end" data-testid="leave-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
        </div>
        {onlyUnpaid && (
          <p
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            data-testid="leave-only-unpaid"
          >
            {year !== new Date().getFullYear() && !paidSetUpForYear
              ? `Paid leave for ${year} has not been set up yet, so `
              : `You have no paid leave left for ${year}, so `}
            {unpaidType
              ? `only ${unpaidType.name} leave can be applied for.`
              : 'no leave type can be applied for. Ask HR.'}
          </p>
        )}
        {overBalance && countedDays > 0 && !splitting && (
          <p
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            data-testid="leave-over-balance"
          >
            You have {dayCount(left)} of {type?.name} left for {year}
            {waiting > 0 ? ` (${dayCount(waiting)} more waiting for approval)` : ''}, and this
            request is {dayCount(countedDays)}. Shorten it
            {canSplit ? ', tick Part paid, the rest unpaid,' : ''}
            {unpaidType ? ` or choose ${unpaidType.name}` : ''}.
          </p>
        )}
        {canSplit && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <label className="flex items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                className="accent-brand-600"
                data-testid="leave-split"
                checked={split}
                onChange={(e) => {
                  setSplit(e.target.checked)
                  if (e.target.checked)
                    setPaidDays(
                      String(Math.max(1, Math.min(working.length - 1, Math.floor(left) || 1))),
                    )
                }}
              />
              Part paid, the rest unpaid
            </label>
            <p className="mt-1 text-xs text-slate-500" data-testid="leave-left">
              {type?.name}: {left} day(s) left
              {waiting > 0 ? ` (${waiting} more waiting for approval)` : ''}
              {!split && working.length > left
                ? ` — you are applying for ${working.length} working days.`
                : '.'}
            </p>
            {split && (
              <div className="mt-2 space-y-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor="leave-paid-days" className="mb-0">
                    Paid days
                  </Label>
                  <Input
                    id="leave-paid-days"
                    data-testid="leave-paid-days"
                    type="number"
                    min={1}
                    max={working.length - 1}
                    step={1}
                    value={paidDays}
                    onChange={(e) => setPaidDays(e.target.value)}
                    className="h-9 w-20"
                  />
                  <span className="text-xs text-slate-500">of {working.length} working days</span>
                </div>
                {paidOver && (
                  <p className="text-xs text-red-700" data-testid="leave-paid-over">
                    That is more than the {dayCount(left)} of {type?.name} you have left. Lower the
                    paid days.
                  </p>
                )}
                {parts.length > 0 && (
                  <ul className="space-y-0.5 text-xs text-slate-700" data-testid="leave-split-preview">
                    {parts.map((p) => (
                      <li key={p.start}>
                        <Badge tone={p.paid ? 'green' : 'slate'}>
                          {p.paid ? type?.name : unpaidType?.name}
                        </Badge>{' '}
                        {formatDate(p.start)}
                        {p.end !== p.start ? ` to ${formatDate(p.end)}` : ''} · {p.days} day(s)
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {countedDays > 0 && !splitting && (
          <p className="text-xs text-slate-500" data-testid="leave-days-hint">
            Counts as <span className="font-semibold text-slate-700">{countedDays}</span>{' '}
            {countedDays === 1 ? 'day' : 'days'} against your balance.
          </p>
        )}
        <div>
          <Label htmlFor="leave-reason">Reason</Label>
          <Textarea id="leave-reason" data-testid="leave-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="submit-leave"
            disabled={blocked}
            loading={apply.isPending || applySplit.isPending}
          >
            Submit
          </Button>
        </div>
      </form>
    </Modal>
  )
}
