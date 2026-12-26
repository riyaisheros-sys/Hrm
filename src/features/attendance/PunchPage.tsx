import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, ClipboardList, Fingerprint, Lock, MapPin } from 'lucide-react'
import {
  useAttendanceConfig,
  useMyAttendance,
  useMyAttendanceRange,
  useTeamAttendance,
  type AttendanceDay,
  type PunchResult,
} from './hooks'
import { usePlanningConfig, usePunchInLock } from '@/features/planning/hooks'
import { useMyLeaveRequests, useHolidays, type LeaveRequestRow } from '@/features/leave/hooks'
import { useAuth } from '@/features/auth/auth-context'
import { useProfile } from '@/features/rbac/profile-context'
import { usePeople } from '@/lib/people'
import { SelfiePunchModal } from './SelfiePunchModal'
import { todayInTz, formatMinutes } from './geo'
import {
  ATTENDANCE_STATUS,
  PAID_LEAVE_META,
  SUNDAY_META,
  UNPAID_LEAVE_META,
  formatLateBy,
  isSunday,
  type StatusMeta,
} from './status'
import {
  clockMinutes,
  datesDesc,
  minuteOfDay,
  monthStats,
  segments,
  shiftDays,
  shortDuration,
  weekOf,
} from './attendanceView'
import { formatDate, formatTime } from '@/lib/format'
import { cn } from '@/lib/cn'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { ModulePolicyLink } from '@/features/policy/PolicyParts'

const STATUS_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(ATTENDANCE_STATUS).map(([k, v]) => [k, v.label]),
)
const HOLIDAY_META: StatusMeta = { label: 'Holiday', code: 'HO', className: 'bg-sky-100 text-sky-800', rgb: [224, 242, 254] }
const NO_PUNCH_META: StatusMeta = { label: 'No punch', code: 'A', className: 'bg-red-50 text-red-700', rgb: [254, 226, 226] }

const hrs = (h: number) => `${h} h`
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** The log's time-of-day track: 7 AM – 11 PM. */
const TRACK_START = 7 * 60
const TRACK_END = 23 * 60

type Period = { key: string; label: string; from: string; to: string }

function periods(today: string): Period[] {
  const out: Period[] = [{ key: '30d', label: '30 days', from: shiftDays(today, -29), to: today }]
  const [y, m] = today.split('-').map(Number)
  for (let i = 0; i < 6; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    const from = d.toISOString().slice(0, 10)
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
    out.push({ key: from, label: MONTHS[d.getUTCMonth()], from, to: last < today ? last : today })
  }
  return out
}

/** "Good morning" in the office timezone. */
function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date())) % 24
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** The approved leave covering a date, if any. */
function leaveOn(leaves: LeaveRequestRow[], date: string) {
  return leaves.find((l) => l.status === 'approved' && l.start_date <= date && l.end_date >= date)
}

export function PunchPage() {
  const { data: config } = useAttendanceConfig()
  const tz = config?.timezone ?? 'Asia/Kolkata'
  const workDate = todayInTz(tz)
  const { data, isLoading } = useMyAttendance(workDate)
  const { profile } = useProfile()
  const toast = useToast()
  const [modalType, setModalType] = useState<'in' | 'out' | null>(null)
  const [summary, setSummary] = useState<PunchResult | null>(null)

  const open = data?.open ?? false
  const day = data?.day
  const punches = data?.punches ?? []
  const { data: lock } = usePunchInLock()
  const { data: planConfig } = usePlanningConfig()
  const locked = !open && !!lock?.locked
  const windowStart = planConfig?.day_start?.slice(0, 5) ?? '10:00'
  const windowEnd = planConfig?.day_end?.slice(0, 5) ?? '18:30'

  function handleSuccess(res: PunchResult) {
    setModalType(null)
    if (res.punch_type === 'out') {
      // Show the end-of-day summary so the employee sees their final
      // attendance status, worked time, late / OT in one place.
      setSummary(res)
    } else {
      toast.success('Punched in', 'Have a good day.')
    }
  }

  const first = profile?.full_name?.split(' ')[0]

  return (
    <div data-testid="attendance-page">
      <PageHeader
        title="My Attendance"
        description={`${greeting(tz)}${first ? `, ${first}` : ''} · ${WEEKDAY[new Date(`${workDate}T00:00:00Z`).getUTCDay()]}, ${formatDate(workDate)}`}
      />
      <ModulePolicyLink module="attendance" />

      {locked && (
        <div
          data-testid="punch-lock-banner"
          className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-semibold">Punch-in locked.</span> Your planning for{' '}
            {lock?.prev_date ? formatDate(lock.prev_date) : 'your last worked day'} is incomplete —
            add slots on the Planning page to meet{' '}
            {config?.minimum_planning_hours
              ? config.minimum_planning_hours + ' planned hours excluding breaks'
              : 'the full working day (' + windowStart + '–' + windowEnd + ')'}
            . Punch-in stays blocked every day until that day is fully planned or an admin unlocks
            it.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <StatsCard today={workDate} />
        <TimingsCard today={workDate} tz={tz} open={open} punches={punches} />

        <Card className="order-first lg:order-none">
          <CardBody className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</p>
                <LiveClock tz={tz} />
              </div>
              <div className="text-right">
                <span
                  data-testid="today-status"
                  data-status={day?.status ?? 'none'}
                  className={cn(
                    'inline-block rounded-full px-2 py-0.5 text-xs font-semibold',
                    day ? (ATTENDANCE_STATUS[day.status]?.className ?? 'bg-slate-100 text-slate-700') : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {day ? (STATUS_LABEL[day.status] ?? day.status) : 'Not started'}
                </span>
                <p className="mt-1 text-xs text-slate-500">
                  Worked{' '}
                  <span data-testid="today-worked" className="font-semibold text-slate-900">
                    {formatMinutes(day?.worked_minutes ?? 0)}
                  </span>
                </p>
                <div className="mt-1 flex justify-end gap-1">
                  {day?.is_late && (
                    <Badge tone="amber" data-testid="today-late">
                      Late by {formatLateBy(day.late_minutes)}
                    </Badge>
                  )}
                  {(day?.overtime_minutes ?? 0) > 0 && <Badge tone="blue">OT</Badge>}
                </div>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              data-testid="punch-button"
              variant={open ? 'danger' : 'primary'}
              onClick={() => setModalType(open ? 'out' : 'in')}
            >
              <Fingerprint className="size-5" />
              {open ? 'Punch Out' : 'Punch In'}
            </Button>

            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="size-3" />
              Within {config?.radius_meters ?? 50} m of the office, with a live selfie.
            </p>

            {isLoading ? (
              <p className="text-xs text-slate-500">Loading…</p>
            ) : punches.length === 0 ? (
              <p className="text-xs text-slate-500" data-testid="punches-empty">
                No punches yet today.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-1.5" data-testid="punches-list">
                {punches.map((p) => (
                  <li
                    key={p.id}
                    data-testid="punch-row"
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700"
                    title={p.distance_meters != null ? `${Math.round(p.distance_meters)} m from office` : undefined}
                  >
                    <Badge tone={p.punch_type === 'in' ? 'green' : 'slate'}>{p.punch_type === 'in' ? 'IN' : 'OUT'}</Badge>
                    {formatTime(p.punched_at)}
                    {p.selfie_path && <span data-testid="punch-selfie">📷</span>}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-sm">
              <Link to="/leave" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                <CalendarPlus className="size-4" /> Apply leave
              </Link>
              <Link to="/planning" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                <ClipboardList className="size-4" /> Day planning
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      {config && (
        <p className="mt-2 text-xs text-slate-400" data-testid="attendance-thresholds">
          Full day {hrs(config.full_day_hours)} ·{' '}
          {'three_quarter_day_hours' in config && `Quarter leave ${hrs(Number(config.three_quarter_day_hours))} · `}
          Half day {hrs(config.half_day_hours)} · Quarter day {hrs(config.quarter_day_hours)} (including a{' '}
          {config.break_minutes} min break). Below that the day counts as absent. Punching in up to{' '}
          {config.grace_minutes} min after {config.work_start.slice(0, 5)} is not marked late.
        </p>
      )}

      <LogsCard today={workDate} tz={tz} open={open} />

      {modalType && (
        <SelfiePunchModal type={modalType} onClose={() => setModalType(null)} onSuccess={handleSuccess} />
      )}

      {summary && <PunchOutSummaryModal summary={summary} onClose={() => setSummary(null)} />}
    </div>
  )
}

function LiveClock({ tz }: { tz: string }) {
  const now = useNow()
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now)
  return (
    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900" data-testid="live-clock">
      {time}
    </p>
  )
}

/** This month's average hours and on-time arrival, for me and my team. */
function StatsCard({ today }: { today: string }) {
  const { user } = useAuth()
  const monthStart = `${today.slice(0, 8)}01`
  const { data } = useMyAttendanceRange(monthStart, today)
  const { data: people } = usePeople()
  const reportIds = useMemo(
    () => (people ?? []).filter((p) => p.reporting_manager_id === user?.id && p.status !== 'inactive').map((p) => p.id),
    [people, user?.id],
  )
  const { data: team } = useTeamAttendance(reportIds, monthStart, today)
  const mine = monthStats(data?.days ?? [])
  const theirs = team && team.length > 0 ? monthStats(team) : null
  const rows: Array<[string, ReturnType<typeof monthStats>]> = [['Me', mine]]
  if (theirs) rows.push([`My team (${reportIds.length})`, theirs])

  return (
    <Card>
      <CardBody>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Attendance stats · {MONTHS[Number(today.slice(5, 7)) - 1]}
        </p>
        <table className="mt-3 w-full text-sm" data-testid="attendance-stats">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="pb-1 font-medium" />
              <th className="pb-1 font-medium">Avg hrs / day</th>
              <th className="pb-1 font-medium">On-time arrival</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, s]) => (
              <tr key={label} className="border-t border-slate-100">
                <td className="py-2 font-medium text-slate-700">{label}</td>
                <td className="py-2 font-semibold text-slate-900">{s ? shortDuration(s.avgMinutes) : '—'}</td>
                <td className="py-2">
                  {s ? (
                    <span className={cn('font-semibold', s.onTimePct >= 80 ? 'text-emerald-700' : s.onTimePct >= 50 ? 'text-amber-700' : 'text-red-700')}>
                      {s.onTimePct}%
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-400">
          {mine ? `${mine.days} worked day${mine.days === 1 ? '' : 's'} this month.` : 'No worked days this month yet.'}
        </p>
      </CardBody>
    </Card>
  )
}

const dotClass = (status: string | undefined) =>
  status === 'full_day' || status === 'present'
    ? 'bg-emerald-500 text-white'
    : status === 'three_quarter_day' || status === 'half_day' || status === 'quarter_day'
      ? 'bg-amber-400 text-white'
      : status === 'absent'
        ? 'bg-red-400 text-white'
        : ''

/** This week at a glance plus today's shift with the time worked so far. */
function TimingsCard({
  today,
  tz,
  open,
  punches,
}: {
  today: string
  tz: string
  open: boolean
  punches: Array<{ punch_type: string; punched_at: string }>
}) {
  const { data: config } = useAttendanceConfig()
  const week = weekOf(today)
  const { data } = useMyAttendanceRange(week[0], today)
  const { data: leaves } = useMyLeaveRequests()
  const now = useNow()
  const byDate = new Map((data?.days ?? []).map((d) => [d.work_date, d]))

  const start = clockMinutes(config?.work_start ?? '10:00')
  const end = clockMinutes(config?.work_end ?? '18:30')
  const span = Math.max(1, end - start)
  const nowMin = minuteOfDay(now.toISOString(), tz)
  const segs = segments(punches, tz, open ? nowMin : null)
  const pct = (m: number) => `${Math.min(100, Math.max(0, ((m - start) / span) * 100))}%`

  return (
    <Card>
      <CardBody>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Timings · this week</p>
        <div className="mt-3 flex justify-between gap-1" data-testid="week-strip">
          {week.map((d) => {
            const rec = byDate.get(d)
            const sunday = isSunday(d)
            const onLeave = !rec && leaveOn(leaves ?? [], d)
            return (
              <div key={d} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-medium uppercase text-slate-400">
                  {WEEKDAY[new Date(`${d}T00:00:00Z`).getUTCDay()].slice(0, 2)}
                </span>
                <span
                  title={rec ? STATUS_LABEL[rec.status] : sunday ? 'Weekly off' : onLeave ? 'On leave' : formatDate(d)}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
                    dotClass(rec?.status) ||
                      (onLeave ? 'bg-indigo-100 text-indigo-700' : sunday ? 'bg-slate-100 text-slate-400' : 'bg-slate-50 text-slate-500'),
                    d === today && 'ring-2 ring-brand-500 ring-offset-1',
                  )}
                >
                  {Number(d.slice(8))}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-slate-700">Today</span>
            <span className="text-xs text-slate-500">
              {formatClock(start)} – {formatClock(end)}
            </span>
          </div>
          <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100" data-testid="shift-bar">
            {segs.map(([a, b], i) => (
              <span
                key={i}
                className="absolute inset-y-0 rounded-full bg-emerald-500"
                style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }}
              />
            ))}
            {nowMin > start && nowMin < end && (
              <span className="absolute inset-y-0 w-0.5 bg-slate-700" style={{ left: pct(nowMin) }} title="Now" />
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Duration {shortDuration(span)}
            {config ? ` · Break ${config.break_minutes} min` : ''}
            {config ? ` · Grace ${config.grace_minutes} min` : ''}
          </p>
        </div>
      </CardBody>
    </Card>
  )
}

const formatClock = (min: number) => {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Attendance log (one row per day) and leave requests for a chosen period. */
function LogsCard({ today, tz, open }: { today: string; tz: string; open: boolean }) {
  const list = useMemo(() => periods(today), [today])
  const [periodKey, setPeriodKey] = useState('30d')
  const [tab, setTab] = useState<'log' | 'leave'>('log')
  const period = list.find((p) => p.key === periodKey) ?? list[0]
  const { data, isLoading } = useMyAttendanceRange(period.from, period.to)
  const { data: leaves } = useMyLeaveRequests()
  const { data: holidays } = useHolidays()
  const now = useNow()

  const byDate = new Map((data?.days ?? []).map((d) => [d.work_date, d]))
  const punchesByDate = new Map<string, Array<{ punch_type: string; punched_at: string }>>()
  for (const p of data?.punches ?? []) {
    const arr = punchesByDate.get(p.work_date) ?? []
    arr.push(p)
    punchesByDate.set(p.work_date, arr)
  }
  const holidayOn = new Map((holidays ?? []).map((h) => [h.holiday_date, h.name]))
  const periodLeaves = (leaves ?? []).filter((l) => l.start_date <= period.to && l.end_date >= period.from)

  return (
    <Card className="mt-4">
      <CardBody>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-sm" role="tablist">
            {(
              [
                ['log', 'Attendance log'],
                ['leave', `Leave requests${periodLeaves.length ? ` (${periodLeaves.length})` : ''}`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                data-testid={`logs-tab-${k}`}
                onClick={() => setTab(k)}
                className={cn(
                  'rounded-md px-3 py-1 font-medium',
                  tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1" data-testid="log-periods">
            {list.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriodKey(p.key)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs font-medium',
                  p.key === period.key
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'log' ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm" data-testid="attendance-log">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Attendance visual</th>
                  <th className="py-2 pr-3 font-medium">Effective</th>
                  <th className="py-2 pr-3 font-medium">Gross</th>
                  <th className="py-2 pr-3 font-medium">Clock in / out</th>
                  <th className="py-2 pr-3 font-medium">Arrival</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-slate-500">
                      Loading…
                    </td>
                  </tr>
                ) : (
                  datesDesc(period.from, period.to).map((d) => (
                    <LogRow
                      key={d}
                      date={d}
                      today={today}
                      tz={tz}
                      rec={byDate.get(d)}
                      punches={punchesByDate.get(d) ?? []}
                      openUntil={d === today && open ? minuteOfDay(now.toISOString(), tz) : null}
                      leave={leaveOn(leaves ?? [], d)}
                      holiday={holidayOn.get(d)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <LeaveList leaves={periodLeaves} />
        )}
      </CardBody>
    </Card>
  )
}

function LogRow({
  date,
  today,
  tz,
  rec,
  punches,
  openUntil,
  leave,
  holiday,
}: {
  date: string
  today: string
  tz: string
  rec: AttendanceDay | undefined
  punches: Array<{ punch_type: string; punched_at: string }>
  openUntil: number | null
  leave: LeaveRequestRow | undefined
  holiday: string | undefined
}) {
  const sunday = isSunday(date)
  const segs = segments(punches, tz, openUntil)
  const firstIn = rec?.first_in_at ? minuteOfDay(rec.first_in_at, tz) : segs[0]?.[0]
  const lastOut = rec?.last_out_at ? minuteOfDay(rec.last_out_at, tz) : (openUntil ?? undefined)
  const gross = firstIn != null && lastOut != null && lastOut > firstIn ? lastOut - firstIn : 0
  const effective = rec?.worked_minutes ?? segs.reduce((s, [a, b]) => s + (b - a), 0)

  const paid = leave?.leave_type?.is_paid !== false
  const meta: StatusMeta | null = rec
    ? (ATTENDANCE_STATUS[rec.status] ?? null)
    : leave
      ? paid
        ? PAID_LEAVE_META
        : UNPAID_LEAVE_META
      : holiday
        ? HOLIDAY_META
        : sunday
          ? { ...SUNDAY_META, label: 'Weekly off' }
          : date < today
            ? NO_PUNCH_META
            : null
  const off = !rec && (sunday || !!holiday)
  const pct = (m: number) => `${Math.min(100, Math.max(0, ((m - TRACK_START) / (TRACK_END - TRACK_START)) * 100))}%`

  return (
    <tr className={cn('border-b border-slate-100', off && 'bg-slate-50/70', date === today && 'bg-brand-50/40')} data-testid="log-row">
      <td className="whitespace-nowrap py-2 pr-3">
        <span className="font-medium text-slate-800">{formatDate(date).slice(0, 5)}</span>{' '}
        <span className="text-xs text-slate-400">{WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}</span>
      </td>
      <td className="py-2 pr-3">
        {off ? (
          <span className="text-xs text-slate-400">{holiday ?? 'Weekly off'}</span>
        ) : leave && !rec ? (
          <span className="text-xs text-slate-500">{leave.leave_type?.name ?? 'Leave'}</span>
        ) : (
          <div className="relative h-2 w-48 rounded-full bg-slate-100">
            {segs.map(([a, b], i) => (
              <span
                key={i}
                className={cn('absolute inset-y-0 rounded-full', rec?.is_late ? 'bg-amber-500' : 'bg-emerald-500')}
                style={{ left: pct(a), width: `max(3px, calc(${pct(b)} - ${pct(a)}))` }}
              />
            ))}
          </div>
        )}
      </td>
      <td className="whitespace-nowrap py-2 pr-3 font-medium text-slate-900">{effective > 0 ? shortDuration(effective) : '—'}</td>
      <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{gross > 0 ? shortDuration(gross) : '—'}</td>
      <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">
        {rec?.first_in_at ? formatTime(rec.first_in_at) : '—'} → {rec?.last_out_at ? formatTime(rec.last_out_at) : openUntil != null ? 'now' : '—'}
        {rec?.missed_punch_out && <Badge tone="red" className="ml-1">Missed out</Badge>}
      </td>
      <td className="whitespace-nowrap py-2 pr-3 text-xs">
        {!rec?.first_in_at ? (
          <span className="text-slate-400">—</span>
        ) : rec.is_late ? (
          <span className="font-medium text-amber-700">{formatLateBy(rec.late_minutes)} late</span>
        ) : (
          <span className="font-medium text-emerald-700">On time</span>
        )}
      </td>
      <td className="whitespace-nowrap py-2">
        {meta ? (
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', meta.className)}>{meta.label}</span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        )}
        {rec?.is_manual && <Badge tone="slate" className="ml-1">Edited</Badge>}
      </td>
    </tr>
  )
}

const LEAVE_TONE: Record<string, 'green' | 'amber' | 'red' | 'slate'> = {
  approved: 'green',
  pending: 'amber',
  rejected: 'red',
  cancelled: 'slate',
}

function LeaveList({ leaves }: { leaves: LeaveRequestRow[] }) {
  if (leaves.length === 0) return <p className="mt-4 text-sm text-slate-500">No leave requests in this period.</p>
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm" data-testid="attendance-leave-list">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            <th className="py-2 pr-3 font-medium">Dates</th>
            <th className="py-2 pr-3 font-medium">Type</th>
            <th className="py-2 pr-3 font-medium">Days</th>
            <th className="py-2 pr-3 font-medium">Reason</th>
            <th className="py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {leaves.map((l) => (
            <tr key={l.id} className="border-b border-slate-100">
              <td className="whitespace-nowrap py-2 pr-3 text-slate-800">
                {formatDate(l.start_date)}
                {l.end_date !== l.start_date && ` → ${formatDate(l.end_date)}`}
              </td>
              <td className="py-2 pr-3">
                {l.leave_type?.name ?? '—'}{' '}
                <span className="text-xs text-slate-400">{l.leave_type?.is_paid === false ? 'Unpaid' : 'Paid'}</span>
              </td>
              <td className="py-2 pr-3">{Number(l.days)}</td>
              <td className="max-w-[16rem] truncate py-2 pr-3 text-slate-600" title={l.reason ?? ''}>
                {l.reason || '—'}
              </td>
              <td className="py-2">
                <Badge tone={LEAVE_TONE[l.status] ?? 'slate'}>{l.status}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-400">
        To apply, edit or cancel leave, open{' '}
        <Link to="/leave" className="font-medium text-brand-700 hover:underline">
          Leave
        </Link>
        .
      </p>
    </div>
  )
}

function PunchOutSummaryModal({ summary, onClose }: { summary: PunchResult; onClose: () => void }) {
  const statusKey = summary.status ?? ''
  const statusMeta = ATTENDANCE_STATUS[statusKey]
  const statusLabel = STATUS_LABEL[statusKey] ?? statusKey ?? '—'
  const worked = summary.worked_minutes ?? 0
  const late = summary.is_late ? (summary.late_minutes ?? 0) : 0
  const ot = summary.overtime_minutes ?? 0
  return (
    <Modal open onClose={onClose} title="You're punched out" testid="punchout-summary-modal">
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
          <p className="text-xs uppercase tracking-wide text-slate-500">Today's attendance</p>
          <p
            data-testid="punchout-status"
            data-status={statusKey}
            className="mt-1 inline-block rounded-full px-3 py-1 text-base font-bold"
            style={
              statusMeta
                ? {
                    background: `rgb(${statusMeta.rgb[0]}, ${statusMeta.rgb[1]}, ${statusMeta.rgb[2]})`,
                    color: '#fff',
                  }
                : { background: '#334155', color: '#fff' }
            }
          >
            {statusLabel}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-md border border-slate-200 bg-white p-3">
            <dt className="text-xs text-slate-500">Worked</dt>
            <dd data-testid="punchout-worked" className="text-lg font-semibold text-slate-900">
              {formatMinutes(worked)}
            </dd>
          </div>
          <div className="rounded-md border border-slate-200 bg-white p-3">
            <dt className="text-xs text-slate-500">Late by</dt>
            <dd data-testid="punchout-late" className="text-lg font-semibold text-slate-900">
              {late > 0 ? formatLateBy(late) : '—'}
            </dd>
          </div>
          <div className="rounded-md border border-slate-200 bg-white p-3">
            <dt className="text-xs text-slate-500">Overtime</dt>
            <dd data-testid="punchout-overtime" className="text-lg font-semibold text-slate-900">
              {ot > 0 ? formatMinutes(ot) : '—'}
            </dd>
          </div>
          <div className="rounded-md border border-slate-200 bg-white p-3">
            <dt className="text-xs text-slate-500">Flags</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {summary.is_late && <Badge tone="amber">Late</Badge>}
              {ot > 0 && <Badge tone="blue">OT</Badge>}
              {!summary.is_late && ot === 0 && <span className="text-sm text-slate-500">—</span>}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-slate-500">
          This is your attendance for today based on your punches. See the full day on My Attendance.
        </p>
        <div className="flex justify-end">
          <Button data-testid="punchout-summary-close" onClick={onClose}>
            OK
          </Button>
        </div>
      </div>
    </Modal>
  )
}
