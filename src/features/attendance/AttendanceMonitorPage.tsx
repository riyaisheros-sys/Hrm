import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarPlus, MapPin, Pencil, Settings } from 'lucide-react'
import { useAttendanceRoster } from './roster'
import { Select } from '@/components/ui/Select'
import {
  type AdminAttendanceRow,
  useAdminAttendance,
  useAttendanceConfig,
  useAttendanceRealtime,
  useCloseStaleAttendance,
  useUpdateAttendanceConfig,
} from './hooks'
import { todayInTz, formatMinutes } from './geo'
import {
  ATTENDANCE_STATUS,
  LEGEND,
  SUNDAY_META,
  formatLateBy,
  isSunday,
  statusLabel,
} from './status'
import { AttendanceCorrectionModal } from './AttendanceCorrectionModal'
import { AttendanceRegister } from './AttendanceRegister'
import { LocationsManager } from './LocationsManager'
import { formatDate, formatTime } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useProfile } from '@/features/rbac/profile-context'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Modal } from '@/components/ui/Modal'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { usePagination } from '@/lib/usePagination'
import { SortFilterTh } from '@/components/ui/SortFilterTh'
import { useTableControls } from '@/lib/useTableControls'

type StatusFilter = '' | 'present' | 'absent' | 'leave' | 'late' | 'overtime' | 'missed'
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent (incl. on leave)' },
  { value: 'leave', label: 'On approved leave' },
  { value: 'late', label: 'Late arrivals' },
  { value: 'overtime', label: 'With overtime' },
  { value: 'missed', label: 'Missed punch-out' },
]
type MonitorRow = AdminAttendanceRow & { _noPunch?: boolean; _onLeave?: boolean }

export function AttendanceMonitorPage() {
  const { hasPermission } = useProfile()
  const canAdd = hasPermission('attendance.add')
  const canEdit = hasPermission('attendance.edit')
  const { data: config } = useAttendanceConfig()
  const tz = config?.timezone ?? 'Asia/Kolkata'
  const today = todayInTz(tz)
  // Dashboard tiles deep-link here with ?date=YYYY-MM-DD&status=absent etc.
  const [searchParams] = useSearchParams()
  const paramDate = searchParams.get('date')
  const initialDate = paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : today
  const paramStatus = searchParams.get('status') as StatusFilter | null
  const [from, setFrom] = useState(initialDate)
  const [to, setTo] = useState(initialDate)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    paramStatus && STATUS_FILTERS.some((f) => f.value === paramStatus) ? paramStatus : '',
  )
  const { data: rows = [], isLoading } = useAdminAttendance(from, to)
  const roster = useAttendanceRoster(
    from,
    rows.map((r) => r.user_id),
  )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [locationsOpen, setLocationsOpen] = useState(false)
  const [view, setView] = useState<'list' | 'register'>('list')
  const [correction, setCorrection] = useState<{ userId: string; date: string } | null>(null)
  const multiDay = from !== to

  // Expected employees with no attendance row for the day. They never punched,
  // so they have no attendance_days record — but they ARE absent. Who counts
  // as "expected" is decided by the shared roster rule (same as the dashboard).
  // Only meaningful for a single day.
  // People on approved full-day leave are not at work either: they are listed
  // as absent too, marked "On leave" so they can be told apart (client, 26 Nov).
  const rosterAbsent = useMemo(
    () => [
      ...roster.notPunched.map((u) => ({ u, onLeave: false })),
      // On a Sunday / holiday nobody is expected, so leave does not matter.
      ...(roster.offDay ? [] : roster.onLeave).map((u) => ({ u, onLeave: true })),
    ],
    [roster.notPunched, roster.onLeave, roster.offDay],
  )
  const notPunched = useMemo<MonitorRow[]>(() => {
    if (multiDay) return []
    return rosterAbsent.map(
      ({ u, onLeave }) =>
        ({
          id: `not-punched-${u.id}`,
          user_id: u.id,
          work_date: from,
          status: 'absent',
          worked_minutes: 0,
          credited_minutes: 0,
          late_minutes: 0,
          overtime_minutes: 0,
          punch_count: 0,
          first_in_at: null,
          last_out_at: null,
          is_late: false,
          missed_punch_out: false,
          is_manual: false,
          remarks: null,
          profiles: { full_name: u.full_name, email: u.email },
          _noPunch: !onLeave,
          _onLeave: onLeave,
        }) as unknown as MonitorRow,
    )
  }, [rosterAbsent, multiDay, from])

  const filteredRows = useMemo<MonitorRow[]>(() => {
    switch (statusFilter) {
      case 'present':
        return rows.filter((r) => r.status !== 'absent')
      case 'absent':
        return [...rows.filter((r) => r.status === 'absent'), ...notPunched]
      case 'leave':
        return notPunched.filter((r) => r._onLeave)
      case 'late':
        return rows.filter((r) => r.is_late)
      case 'overtime':
        return rows.filter((r) => (r.overtime_minutes ?? 0) > 0)
      case 'missed':
        return rows.filter((r) => r.missed_punch_out)
      default:
        // The daily list is the whole roster: who came, and who did not.
        return [...rows, ...notPunched]
    }
  }, [rows, notPunched, statusFilter])
  const controls = useTableControls(filteredRows, {
    employee: (r) => r.profiles?.full_name || r.profiles?.email || r.user_id,
    date: (r) => r.work_date,
    status: (r) => statusLabel(r.status),
    worked: (r) => r.worked_minutes ?? 0,
    firstIn: (r) => r.first_in_at,
    lastOut: (r) => r.last_out_at,
    late: (r) => (r.is_late ? (r.late_minutes ?? 0) : 0),
  })
  const pagination = usePagination(
    controls.rows,
    25,
    `${from}|${to}|${statusFilter}|${controls.stateKey}`,
  )

  useAttendanceRealtime()
  useCloseStaleAttendance()

  const summary = useMemo(() => {
    const s = {
      records: rows.length,
      employees: new Set(rows.map((r) => r.user_id)).size,
      fullDays: 0,
      halfDays: 0,
      // Employees who never punched count as absent too (single day only).
      absents: notPunched.length,
      lates: 0,
      workedMinutes: 0,
      overtimeMinutes: 0,
    }
    for (const r of rows) {
      if (r.status === 'full_day' || r.status === 'present') s.fullDays++
      else if (r.status === 'three_quarter_day' || r.status === 'half_day' || r.status === 'quarter_day') s.halfDays++
      else if (r.status === 'absent') s.absents++
      if (r.is_late) s.lates++
      s.workedMinutes += r.worked_minutes ?? 0
      s.overtimeMinutes += r.overtime_minutes ?? 0
    }
    return s
  }, [rows, notPunched])

  const perEmployee = useMemo(() => {
    if (!multiDay) return []
    const map = new Map<
      string,
      { name: string; email: string; days: number; worked: number; lates: number; overtime: number }
    >()
    for (const r of rows) {
      const key = r.user_id
      const cur = map.get(key) ?? {
        name: r.profiles?.full_name || r.profiles?.email || r.user_id,
        email: r.profiles?.email ?? r.user_id,
        days: 0,
        worked: 0,
        lates: 0,
        overtime: 0,
      }
      if (r.status !== 'absent') cur.days++
      cur.worked += r.worked_minutes ?? 0
      if (r.is_late) cur.lates++
      cur.overtime += r.overtime_minutes ?? 0
      map.set(key, cur)
    }
    return [...map.values()].sort((a, b) => b.worked - a.worked)
  }, [rows, multiDay])

  return (
    <div data-testid="attendance-monitor-page">
      <PageHeader
        title="Attendance Monitor"
        description="Live view — punches sync here in real time."
        actions={
          (canAdd || canEdit) && (
            <div className="flex gap-2">
              {canAdd && (
                <Button
                  variant="outline"
                  data-testid="add-attendance-button"
                  onClick={() => setCorrection({ userId: '', date: today })}
                >
                  <CalendarPlus className="size-4" /> Add attendance
                </Button>
              )}
              {canEdit && (
                <Button
                  variant="outline"
                  data-testid="monitor-locations-button"
                  onClick={() => setLocationsOpen(true)}
                >
                  <MapPin className="size-4" /> Locations
                </Button>
              )}
              {canEdit && (
                <Button
                  variant="outline"
                  data-testid="monitor-settings-button"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Settings className="size-4" /> Settings
                </Button>
              )}
            </div>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['list', 'register'] as const).map((v) => (
            <button
              key={v}
              data-testid={`monitor-view-${v}`}
              onClick={() => setView(v)}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-medium',
                view === v ? 'text-brand-700 bg-white shadow-sm' : 'text-slate-500',
              )}
            >
              {v === 'list' ? 'Daily list' : 'Monthly register'}
            </button>
          ))}
        </div>
      </div>

      {view === 'register' && (
        <>
          <AttendanceRegister
            today={today}
            onCellClick={canEdit ? (userId, date) => setCorrection({ userId, date }) : undefined}
          />
          <div
            className="mt-4 flex flex-wrap items-center gap-1.5"
            data-testid="attendance-legend"
          >
            {LEGEND.map((m) => (
              <span
                key={m.label}
                className={cn('rounded-full px-2 py-0.5 text-xs font-medium', m.className)}
              >
                {m.label}
              </span>
            ))}
          </div>
        </>
      )}

      {view === 'list' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Label htmlFor="monitor-from" className="mb-0">
              From
            </Label>
            <Input
              id="monitor-from"
              data-testid="monitor-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="w-44"
            />
            <Label htmlFor="monitor-to" className="mb-0">
              To
            </Label>
            <Input
              id="monitor-to"
              data-testid="monitor-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="w-44"
            />
            <Label htmlFor="monitor-status" className="mb-0">
              Status
            </Label>
            <Select
              id="monitor-status"
              data-testid="monitor-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-44"
            >
              {STATUS_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
            <span className="ml-2 inline-flex items-center gap-1.5 text-xs text-emerald-600">
              <span className="size-2 animate-pulse rounded-full bg-emerald-500" /> live
            </span>
          </div>

          {!multiDay && roster.ready && (roster.offDay || roster.onLeave.length > 0 || roster.notTracked.length > 0) && (
            <div
              data-testid="monitor-roster-note"
              className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
            >
              {roster.offDay && (
                <p>
                  <span className="font-medium text-slate-800">{roster.offDay}</span> — nobody is
                  expected, so no one is counted absent.
                </p>
              )}
              {roster.onLeave.length > 0 && (
                <p>
                  <span className="font-medium text-slate-800">On approved leave:</span>{' '}
                  {roster.onLeave.map((u) => u.full_name || u.email).join(', ')}
                </p>
              )}
              {roster.notTracked.length > 0 && (
                <p>
                  <span className="font-medium text-slate-800">Not counted for attendance:</span>{' '}
                  {roster.notTracked.map((u) => u.full_name || u.email).join(', ')} — they have never
                  marked attendance. Change this per person in Users → Edit → Attendance.
                </p>
              )}
            </div>
          )}

          <div
            data-testid="monitor-summary"
            className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7"
          >
            <SummaryTile
              label="Employees"
              value={String(summary.employees)}
              testid="summary-employees"
            />
            <SummaryTile label="Records" value={String(summary.records)} testid="summary-records" />
            <SummaryTile
              label="Full / Present"
              value={String(summary.fullDays)}
              testid="summary-full"
              tone="text-emerald-600"
            />
            <SummaryTile
              label="Half / Quarter"
              value={String(summary.halfDays)}
              testid="summary-half"
              tone="text-amber-600"
            />
            <SummaryTile
              label="Absent"
              value={String(summary.absents)}
              testid="summary-absent"
              tone="text-red-600"
            />
            <SummaryTile
              label="Late arrivals"
              value={String(summary.lates)}
              testid="summary-late"
              tone="text-amber-600"
            />
            <SummaryTile
              label="Total worked"
              value={formatMinutes(summary.workedMinutes)}
              testid="summary-worked"
            />
          </div>

          {multiDay && perEmployee.length > 0 && (
            <div className="mb-6">
              <h3 className="mb-2 text-sm font-semibold text-slate-700">
                Per-employee summary ({formatDate(from)} → {formatDate(to)})
              </h3>
              <Table data-testid="monitor-emp-summary">
                <Thead>
                  <tr>
                    <Th>Employee</Th>
                    <Th>Days present</Th>
                    <Th>Total worked</Th>
                    <Th>Late</Th>
                    <Th>Overtime</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {perEmployee.map((e) => (
                    <tr key={e.email} data-testid={`emp-summary-${e.email}`}>
                      <Td className="font-medium text-slate-900">{e.name}</Td>
                      <Td>{e.days}</Td>
                      <Td>{formatMinutes(e.worked)}</Td>
                      <Td>{e.lates > 0 ? <Badge tone="amber">{e.lates}</Badge> : '—'}</Td>
                      <Td>{e.overtime > 0 ? formatMinutes(e.overtime) : '—'}</Td>
                    </tr>
                  ))}
                </Tbody>
              </Table>
            </div>
          )}

          {!isLoading && filteredRows.length === 0 ? (
            <EmptyState
              title={
                statusFilter
                  ? 'No employees match this status for the selected date'
                  : 'No attendance recorded for this range'
              }
              testid="monitor-empty"
            />
          ) : (
            <Table data-testid="monitor-table">
              <Thead>
                <tr>
                  <SortFilterTh controls={controls} k="employee">Employee</SortFilterTh>
                  {multiDay && <SortFilterTh controls={controls} k="date">Date</SortFilterTh>}
                  <SortFilterTh controls={controls} k="status">Status</SortFilterTh>
                  <SortFilterTh controls={controls} k="worked" filterable={false}>Worked</SortFilterTh>
                  <SortFilterTh controls={controls} k="firstIn" filterable={false}>First In</SortFilterTh>
                  <SortFilterTh controls={controls} k="lastOut" filterable={false}>Last Out</SortFilterTh>
                  <SortFilterTh controls={controls} k="late" filterable={false}>Late by</SortFilterTh>
                  <Th>Flags</Th>
                  {canEdit && <Th className="w-px" />}
                </tr>
              </Thead>
              <Tbody>
                {pagination.pagedItems.map((r) => {
                  const sunday = isSunday(r.work_date)
                  return (
                    <tr
                      key={r.id}
                      data-testid={`monitor-row-${r.profiles?.email ?? r.user_id}`}
                      className={cn(sunday && 'bg-slate-100/70')}
                    >
                      <Td className="font-medium text-slate-900">
                        {r.profiles?.full_name || r.profiles?.email || r.user_id}
                      </Td>
                      {multiDay && (
                        <Td className="text-xs whitespace-nowrap text-slate-500">
                          {formatDate(r.work_date)}
                        </Td>
                      )}
                      <Td>
                        <span data-status={r.status}>
                          <Badge className={ATTENDANCE_STATUS[r.status]?.className}>
                            {statusLabel(r.status)}
                          </Badge>
                        </span>
                      </Td>
                      <Td>{formatMinutes(r.worked_minutes)}</Td>
                      <Td className="text-xs whitespace-nowrap text-slate-500">
                        {formatTime(r.first_in_at) || '—'}
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-slate-500">
                        {formatTime(r.last_out_at) || '—'}
                      </Td>
                      <Td data-testid="monitor-late-by" className="whitespace-nowrap">
                        {r.is_late ? (
                          <Badge tone="amber">{formatLateBy(r.late_minutes) || 'Late'}</Badge>
                        ) : (
                          '—'
                        )}
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {sunday && <Badge className={SUNDAY_META.className}>Sunday</Badge>}
                          {r._noPunch && <Badge tone="slate">No punch</Badge>}
                          {r._onLeave && <Badge tone="blue">On leave (approved)</Badge>}
                          {r.overtime_minutes > 0 && (
                            <Badge tone="blue">OT {r.overtime_minutes}m</Badge>
                          )}
                          {r.missed_punch_out && <Badge tone="red">Missed punch-out</Badge>}
                          {r.is_manual && (
                            <span title={r.remarks ?? undefined}>
                              <Badge tone="slate">Corrected</Badge>
                            </span>
                          )}
                        </div>
                      </Td>
                      {canEdit && (
                        <Td>
                          <button
                            data-testid="correct-attendance-button"
                            aria-label={`Correct attendance of ${r.profiles?.full_name ?? 'employee'}`}
                            className="hover:text-brand-600 rounded-md p-1 text-slate-400"
                            onClick={() => setCorrection({ userId: r.user_id, date: r.work_date })}
                          >
                            <Pencil className="size-4" />
                          </button>
                        </Td>
                      )}
                    </tr>
                  )
                })}
              </Tbody>
            </Table>
          )}
          <Pagination {...pagination} testid="monitor-pagination" />
        </>
      )}

      {correction && (
        <AttendanceCorrectionModal
          initialUserId={correction.userId}
          initialDate={correction.date}
          today={today}
          tz={tz}
          onClose={() => setCorrection(null)}
        />
      )}

      {settingsOpen && <ConfigModal onClose={() => setSettingsOpen(false)} />}
      {locationsOpen && <LocationsManager onClose={() => setLocationsOpen(false)} />}
    </div>
  )
}

function SummaryTile({
  label,
  value,
  testid,
  tone = 'text-slate-900',
}: {
  label: string
  value: string
  testid: string
  tone?: string
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2" data-testid={testid}>
      <div className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">{label}</div>
      <div className={`text-lg font-semibold ${tone}`}>{value}</div>
    </div>
  )
}

function ConfigModal({ onClose }: { onClose: () => void }) {
  const { data: config } = useAttendanceConfig()
  const update = useUpdateAttendanceConfig()
  const toast = useToast()
  const [radius, setRadius] = useState(String(config?.radius_meters ?? 50))
  const [fullDay, setFullDay] = useState(String(config?.full_day_hours ?? 8.5))
  const [halfDay, setHalfDay] = useState(String(config?.half_day_hours ?? 4.25))
  const [quarterDay, setQuarterDay] = useState(String(config?.quarter_day_hours ?? 2.13))
  const [grace, setGrace] = useState(String(config?.grace_minutes ?? 5))
  const [breakMin, setBreakMin] = useState(String(config?.break_minutes ?? 60))
  const [accuracyCap, setAccuracyCap] = useState(String(config?.location_accuracy_cap_m ?? 100))

  return (
    <Modal open onClose={onClose} title="Attendance settings" testid="config-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate(
            {
              radius_meters: Number(radius),
              full_day_hours: Number(fullDay),
              half_day_hours: Number(halfDay),
              quarter_day_hours: Number(quarterDay),
              grace_minutes: Number(grace),
              break_minutes: Number(breakMin),
              location_accuracy_cap_m: Number(accuracyCap),
            },
            {
              onSuccess: () => {
                toast.success('Settings saved')
                onClose()
              },
              onError: (err) => toast.error('Save failed', (err as Error).message),
            },
          )
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="cfg-radius">Radius (m)</Label>
            <Input
              id="cfg-radius"
              data-testid="cfg-radius"
              type="number"
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-grace">Grace / consideration (min)</Label>
            <Input
              id="cfg-grace"
              data-testid="cfg-grace"
              type="number"
              min="0"
              value={grace}
              onChange={(e) => setGrace(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-full">Full day (hrs)</Label>
            <Input
              id="cfg-full"
              data-testid="cfg-full-day"
              type="number"
              step="0.01"
              value={fullDay}
              onChange={(e) => setFullDay(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-half">Half day (hrs)</Label>
            <Input
              id="cfg-half"
              data-testid="cfg-half-day"
              type="number"
              step="0.01"
              value={halfDay}
              onChange={(e) => setHalfDay(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-quarter">Quarter day (hrs)</Label>
            <Input
              id="cfg-quarter"
              data-testid="cfg-quarter-day"
              type="number"
              step="0.01"
              value={quarterDay}
              onChange={(e) => setQuarterDay(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-break">Break included (min)</Label>
            <Input
              id="cfg-break"
              data-testid="cfg-break"
              type="number"
              min="0"
              value={breakMin}
              onChange={(e) => setBreakMin(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cfg-accuracy">GPS accuracy allowance (m)</Label>
            <Input
              id="cfg-accuracy"
              data-testid="cfg-accuracy"
              type="number"
              min="0"
              value={accuracyCap}
              onChange={(e) => setAccuracyCap(e.target.value)}
            />
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Day thresholds include the break: a punch-out gap up to the break allowance still counts
          towards the day. The grace minutes apply both to late marking and to each threshold. GPS
          accuracy allowance extends the radius by the device&apos;s reported accuracy, up to this
          cap (0 = strict radius).
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-config" loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
