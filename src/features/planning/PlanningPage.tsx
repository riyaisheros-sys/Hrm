import { useMemo, useState, type ReactNode } from 'react'
import { History, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  planningCoverage,
  useDeleteSlot,
  usePlanningConfig,
  usePlanningHistory,
  usePlanningSlots,
  useSlotTaskIds,
  useUpsertSlot,
  type PlanningSlot,
} from './hooks'
import { BreakRow } from './BreakRow'
import { useAttendanceConfig } from '@/features/attendance/hooks'
import { minimumMinutes, dayTimeline, nextSlot, addHours, slotLabelFromRange } from './util'
import { useOpenTaskCount, useEffectiveCapacity } from '@/features/tasks/hooks'
import { groupFitsType } from '@/features/tasks/taskMaster'
import {
  useTaskCategories,
  useTasks,
  isRoutine,
  useLogRoutineWork,
  type TaskNature,
} from '@/features/tasks/hooks'
import { todayInTz, formatMinutes } from '@/features/attendance/geo'
import { useAuth } from '@/features/auth/auth-context'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Textarea } from '@/components/ui/Textarea'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/EmptyState'
import { ModulePolicyLink } from '@/features/policy/PolicyParts'

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = {
  high: 'red',
  medium: 'amber',
  low: 'slate',
}

export function PlanningPage() {
  const { data: config } = usePlanningConfig()
  const { data: attendance } = useAttendanceConfig()
  const minimum = attendance?.minimum_planning_hours ?? 0
  const tz = attendance?.timezone ?? 'Asia/Kolkata'
  const toast = useToast()
  const today = todayInTz(tz)
  const interval = config?.slot_interval_hours ?? 2
  const [planDate, setPlanDate] = useState(today)
  const { data: slots = [], isLoading } = usePlanningSlots(planDate, 'day')
  const [suggestion, setSuggestion] = useState<{ start: string; end: string } | null>(null)
  const [editSlot, setEditSlot] = useState<PlanningSlot | null>(null)

  const defaultStart = config?.day_start?.slice(0, 5) ?? '10:00'
  const windowStart = config?.day_start?.slice(0, 5) ?? '10:00'
  const windowEnd = config?.day_end?.slice(0, 5) ?? '18:30'

  const coverage = planningCoverage(slots, windowStart, windowEnd)

  const { rows, planned, breaks } = dayTimeline(slots)
  const complete = minimum > 0 ? planned >= minimumMinutes(minimum) : coverage.covered
  function openSlot() {
    const now =
      planDate === todayInTz(tz)
        ? new Intl.DateTimeFormat('en-GB', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).format(new Date())
        : undefined
    const next = nextSlot(slots, windowStart, windowEnd, interval, now)
    if (!next) return toast.error('No free time left on this date')
    setSuggestion(next)
  }
  const nextIndex = slots.reduce((mx, s) => Math.max(mx, s.slot_index), -1) + 1

  return (
    <div data-testid="planning-page">
      <PageHeader
        title="Planning & Updates"
        description={`Plan your working day (${windowStart}–${windowEnd}) as slots, then open a slot to update it as work progresses.`}
        actions={
          <Badge
            tone={complete ? 'green' : 'amber'}
            data-testid="compliance-status"
            data-compliant={complete}
          >
            {complete ? 'Planning complete' : 'Planning pending'}
          </Badge>
        }
      />
      <ModulePolicyLink module="planning" />

      <p className="mb-3 text-sm text-slate-600">
        Planned <strong>{formatMinutes(planned)}</strong> · Breaks{' '}
        <strong>{formatMinutes(breaks)}</strong>
        {minimum > 0 && (
          <>
            {' '}
            · Minimum for full attendance <strong>{formatMinutes(minimumMinutes(minimum))}</strong>
          </>
        )}
      </p>
      {!complete && (
        <div
          data-testid="coverage-hint"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          {minimum > 0 ? (
            <>
              Plan another {formatMinutes(minimumMinutes(minimum) - planned)}. Breaks are excluded.
            </>
          ) : (
            <>
              The first uncovered time is {coverage.gapStart}. The current policy requires
              continuous coverage from {windowStart} to {windowEnd}.
            </>
          )}{' '}
          Incomplete planning on a worked day can lock the next punch-in.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section data-testid="day-plan-section">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="plan-date" className="mb-0">
                Plan for
              </Label>
              <Input
                id="plan-date"
                data-testid="plan-date"
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="w-44"
              />
              {planDate === today && <Badge tone="blue">Today</Badge>}
            </div>
            <Button data-testid="add-slot" disabled={isLoading} onClick={openSlot}>
              <Plus className="size-4" /> Add slot
            </Button>
          </div>

          {slots.length === 0 ? (
            <EmptyState
              title="No slots planned yet"
              description='Use "Add slot" to plan your first slot of the day.'
              testid="planning-empty"
            />
          ) : (
            <Card>
              <ul className="divide-y divide-slate-100" data-testid="slots-list">
                {rows.map((row) =>
                  'slot' in row ? (
                    <SlotRow
                      key={row.slot.id}
                      slot={row.slot}
                      onEdit={() => setEditSlot(row.slot)}
                    />
                  ) : (
                    <BreakRow key={row.start} {...row} />
                  ),
                )}
              </ul>
            </Card>
          )}
        </section>

        <TaskBrief />
      </div>

      {suggestion && (
        <SlotFormModal
          planDate={planDate}
          slotIndex={nextIndex}
          defaultStart={suggestion.start}
          defaultEnd={suggestion.end}
          intervalHours={interval}
          onClose={() => setSuggestion(null)}
        />
      )}
      {editSlot && (
        <SlotFormModal
          planDate={planDate}
          slot={editSlot}
          slotIndex={editSlot.slot_index}
          defaultStart={defaultStart}
          intervalHours={interval}
          onClose={() => setEditSlot(null)}
        />
      )}
    </div>
  )
}

/** Compact overview of the user's open tasks so planning slots is easier. */
function TaskBrief() {
  const { data: tasks = [] } = useTasks()
  const open = useMemo(() => tasks.filter((t) => !t.status?.is_terminal).slice(0, 10), [tasks])

  return (
    <aside data-testid="planning-task-brief">
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">
        Your open tasks
      </h2>
      {open.length === 0 ? (
        <p className="text-sm text-slate-400" data-testid="task-brief-empty">
          No open tasks — you're all caught up.
        </p>
      ) : (
        <ul className="space-y-2">
          {open.map((t) => (
            <li
              key={t.id}
              data-testid="task-brief-item"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">{t.title}</span>
                <Badge tone={PRIORITY_TONE[t.priority] ?? 'slate'}>{t.priority}</Badge>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <span>{t.status?.name ?? '—'}</span>
                {t.due_date && <span>· due {t.due_date}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}

/** One planned slot as a read-only row — open it to edit. */
function SlotRow({ slot, onEdit }: { slot: PlanningSlot; onEdit: () => void }) {
  const del = useDeleteSlot()
  const toast = useToast()
  const [historyOpen, setHistoryOpen] = useState(false)

  const tid = slot.slot_index
  const label =
    slot.start_time && slot.end_time
      ? slotLabelFromRange(slot.start_time, slot.end_time)
      : slot.slot_label

  return (
    <li data-testid={`slot-card-${tid}`} className="flex items-center gap-3 px-4 py-3">
      <span
        className="w-28 shrink-0 text-sm font-semibold text-slate-700"
        data-testid={`slot-label-${tid}`}
      >
        {label}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-sm font-medium text-slate-800"
          data-testid={`slot-planning-${tid}`}
        >
          {slot.task_name || (
            <span className="font-normal text-slate-400">Nothing planned yet</span>
          )}
        </p>
        {(slot.remarks || slot.challenges) && (
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {slot.remarks && (
              <span data-testid={`slot-working-${tid}`}>Working: {slot.remarks}</span>
            )}
            {slot.remarks && slot.challenges && <span> · </span>}
            {slot.challenges && (
              <span className="text-amber-700" data-testid={`slot-challenges-${tid}`}>
                Challenges: {slot.challenges}
              </span>
            )}
          </p>
        )}
      </div>
      <Badge
        tone={(slot.progress ?? 0) >= 100 ? 'green' : 'blue'}
        data-testid={`slot-progress-${tid}`}
      >
        {slot.progress ?? 0}%
      </Badge>
      <div className="flex shrink-0 items-center gap-1">
        <button
          data-testid={`slot-edit-${tid}`}
          aria-label={`Edit slot ${label}`}
          className="hover:text-brand-600 rounded p-1 text-slate-400 hover:bg-slate-100"
          onClick={onEdit}
        >
          <Pencil className="size-4" />
        </button>
        <button
          data-testid={`slot-history-${tid}`}
          aria-label={`History for ${label}`}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          onClick={() => setHistoryOpen(true)}
        >
          <History className="size-4" />
        </button>
        <button
          data-testid={`slot-delete-${tid}`}
          aria-label={`Delete slot ${label}`}
          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
          onClick={() =>
            del.mutate(slot.id, {
              onSuccess: () => toast.success('Slot removed'),
              onError: (e) => toast.error('Delete failed', (e as Error).message),
            })
          }
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {historyOpen && (
        <SlotHistoryModal slotId={slot.id} label={label} onClose={() => setHistoryOpen(false)} />
      )}
    </li>
  )
}

const NO_GROUP = '__none'

/** Add/edit a slot: times first, then Planning · Working · Completion % · Challenges. */
function SlotFormModal({
  planDate,
  slot,
  slotIndex,
  defaultStart,
  defaultEnd,
  intervalHours,
  onClose,
}: {
  planDate: string
  slot?: PlanningSlot
  slotIndex: number
  defaultStart: string
  defaultEnd?: string
  intervalHours: number
  onClose: () => void
}) {
  const upsert = useUpsertSlot()
  const logRoutine = useLogRoutineWork()
  const { user } = useAuth()
  const { data: tasks = [] } = useTasks()
  const { data: categories = [] } = useTaskCategories()
  const toast = useToast()
  const [start, setStart] = useState(slot?.start_time?.slice(0, 5) ?? defaultStart)
  const [end, setEnd] = useState(
    slot?.end_time?.slice(0, 5) ??
      defaultEnd ??
      addHours(slot?.start_time?.slice(0, 5) ?? defaultStart, intervalHours),
  )
  const [planning, setPlanning] = useState(slot?.task_name ?? '')
  // Ticked task groups narrow the task list; none ticked shows every group.
  const [groupIds, setGroupIds] = useState<string[]>([])
  // Routine / New classification narrows the list too (client, 17 Dec).
  const [natureView, setNatureView] = useState<'' | TaskNature>('')
  // Several tasks can be worked on in one slot; the first is the slot's main task.
  const { data: linkedIds } = useSlotTaskIds(slot?.id)
  const [pickedIds, setPickedIds] = useState<string[] | null>(null)
  const taskIds = pickedIds ?? (linkedIds?.length ? linkedIds : slot?.task_id ? [slot.task_id] : [])
  const titleOf = (id: string) => tasks.find((t) => t.id === id)?.title ?? 'Task'
  const autoText = (ids: string[]) => ids.map(titleOf).join(' + ')
  const toggleTask = (id: string) => {
    const next = taskIds.includes(id) ? taskIds.filter((x) => x !== id) : [...taskIds, id]
    // Keep the planning text in step while it is still the automatic one.
    if (!planning.trim() || planning === autoText(taskIds)) setPlanning(autoText(next))
    setPickedIds(next)
  }
  const [working, setWorking] = useState(slot?.remarks ?? '')
  const [progress, setProgress] = useState(slot?.progress ?? 0)
  const [challenges, setChallenges] = useState(slot?.challenges ?? '')
  const groupNames = new Map(categories.map((c) => [c.id, c.name]))
  // Tasks without a group, or in one that is no longer active, sit together.
  const groupOf = (categoryId: string | null) =>
    categoryId && groupNames.has(categoryId) ? categoryId : NO_GROUP
  const openTasks = tasks.filter((task) => !task.status?.is_terminal)
  const groupCount = new Map<string, number>()
  for (const task of openTasks) {
    const group = groupOf(task.category_id)
    groupCount.set(group, (groupCount.get(group) ?? 0) + 1)
  }
  // Groups sit under a task type (task master); a chosen type narrows them.
  const groups = [
    ...categories
      .filter((c) => !natureView || groupIds.includes(c.id) || groupFitsType(c.nature, natureView))
      .map((c) => ({ id: c.id, name: c.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    ...(groupCount.has(NO_GROUP) ? [{ id: NO_GROUP, name: 'No group' }] : []),
  ]
  const toggleGroup = (id: string) =>
    setGroupIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  const pendingTasks = openTasks.filter(
    (task) =>
      (groupIds.length === 0 || groupIds.includes(groupOf(task.category_id))) &&
      (!natureView || (natureView === 'routine') === isRoutine(task)),
  )
  const routineCount = openTasks.filter(isRoutine).length
  const taskSections = (['routine', 'new'] as const)
    .map((kind) => ({
      kind,
      label: kind === 'routine' ? 'Routine tasks' : 'New tasks',
      tasks: pendingTasks
        .filter((t) => (kind === 'routine') === isRoutine(t))
        .sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .filter((section) => section.tasks.length > 0)

  return (
    <Modal
      open
      onClose={onClose}
      title={slot ? `Edit slot · ${slotLabelFromRange(start, end)}` : 'Add slot'}
      testid="slot-form-modal"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!start || !end || end <= start) {
            toast.error('Invalid slot', 'End time must be after the start time.')
            return
          }
          upsert.mutate(
            {
              planDate,
              kind: 'day',
              slotIndex,
              slotLabel: slotLabelFromRange(start, end),
              taskName: planning,
              taskId: taskIds[0] ?? null,
              taskIds,
              progress,
              challenges,
              remarks: working,
              startTime: start,
              endTime: end,
              // Known links save a lookup; unknown (still loading) are looked up.
              previousTaskIds: slot ? linkedIds : [],
            },
            {
              onSuccess: () => {
                // A slot finished at 100% marks its routine tasks done for that
                // day; the routine task itself stays open.
                if (progress >= 100) {
                  const routineIds = taskIds.filter((id) => {
                    const task = tasks.find((t) => t.id === id)
                    return task && isRoutine(task) && !task.status?.is_terminal
                  })
                  for (const id of routineIds)
                    logRoutine.mutate({
                      taskId: id,
                      date: planDate,
                      note: working.trim() || planning.trim() || undefined,
                      source: 'planning',
                    })
                }
                toast.success(slot ? 'Slot saved' : 'Slot added')
                onClose()
              },
              onError: (err) => {
                const msg = (err as Error).message
                if (msg.includes('planning_overlap')) {
                  toast.error(
                    'Overlapping slot',
                    'This time range overlaps with another slot on the same day. Shift or shorten it.',
                  )
                } else if (msg.includes('planning_capacity_exceeded')) {
                  toast.error(
                    'Over task capacity',
                    'Close or get approvals on some open tasks before planning more work.',
                  )
                } else {
                  toast.error('Save failed', msg)
                }
              },
            },
          )
        }}
      >
        {user?.id && <PlanningCapacityBanner userId={user.id} />}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="slot-form-start">Start</Label>
            <Input
              id="slot-form-start"
              data-testid="slot-form-start"
              type="time"
              value={start}
              onChange={(e) => {
                setStart(e.target.value)
                if (e.target.value && end <= e.target.value)
                  setEnd(addHours(e.target.value, intervalHours))
              }}
              required
            />
          </div>
          <div>
            <Label htmlFor="slot-form-end">End</Label>
            <Input
              id="slot-form-end"
              data-testid="slot-form-end"
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Task groups</Label>
                {groupIds.length > 0 && (
                  <button
                    type="button"
                    data-testid="slot-form-groups-clear"
                    className="text-brand-600 text-xs font-medium hover:underline"
                    onClick={() => setGroupIds([])}
                  >
                    Show all groups
                  </button>
                )}
              </div>
              <div
                className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white"
                data-testid="slot-form-group-list"
              >
                {groups.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-400">No task groups.</p>
                ) : (
                  groups.map((group) => (
                    <label
                      key={group.id}
                      className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm last:border-b-0 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="accent-brand-600"
                        data-testid="slot-form-group-opt"
                        checked={groupIds.includes(group.id)}
                        onChange={() => toggleGroup(group.id)}
                      />
                      <span className="flex-1 text-slate-800">{group.name}</span>
                      <span className="text-xs text-slate-400">
                        {groupCount.get(group.id) ?? 0}
                      </span>
                    </label>
                  ))
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Tick one or more groups to see their tasks. None ticked shows all groups.
              </p>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <Label className="mb-0">Tasks in this slot</Label>
                <div
                  className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs"
                  data-testid="slot-form-nature"
                >
                  {(
                    [
                      ['', 'All'],
                      ['routine', `Routine${routineCount ? ` (${routineCount})` : ''}`],
                      ['new', 'New'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value || 'all'}
                      type="button"
                      data-testid={`slot-form-nature-${value || 'all'}`}
                      onClick={() => setNatureView(value)}
                      className={
                        natureView === value
                          ? 'bg-brand-600 px-2.5 py-1 font-medium text-white'
                          : 'bg-white px-2.5 py-1 text-slate-600 hover:bg-slate-50'
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {taskIds.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5" data-testid="slot-form-picked">
                  {taskIds.map((id, i) => (
                    <span
                      key={id}
                      className="bg-brand-50 text-brand-800 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                    >
                      {i === 0 && <span className="text-brand-500">Main ·</span>}
                      {titleOf(id)}
                      <button
                        type="button"
                        aria-label={`Remove ${titleOf(id)} from this slot`}
                        className="text-brand-400 hover:text-brand-800"
                        onClick={() => toggleTask(id)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div
                className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white"
                data-testid="slot-form-task-list"
              >
                {pendingTasks.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-400">
                    No pending tasks in these groups.
                  </p>
                ) : (
                  taskSections.map((section) => (
                    <div key={section.kind} data-testid={`slot-form-section-${section.kind}`}>
                      <p className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50 px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        {section.label}
                        {section.kind === 'routine' && (
                          <span className="ml-1 font-normal tracking-normal normal-case">
                            · 100% marks them done for the day; they stay open
                          </span>
                        )}
                      </p>
                      {section.tasks.map((task) => (
                        <label
                          key={task.id}
                          className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm last:border-b-0 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            className="accent-brand-600"
                            data-testid={`slot-form-task-opt`}
                            checked={taskIds.includes(task.id)}
                            onChange={() => toggleTask(task.id)}
                          />
                          <span className="flex-1 text-slate-800">{task.title}</span>
                          {groupIds.length !== 1 && (
                            <span className="shrink-0 text-xs text-slate-400">
                              {groupNames.get(task.category_id ?? '') ?? ''}
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  ))
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Tick every task you will work on in this slot. The update below is recorded against
                each of them.
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Create new tasks and task groups from the <strong>Tasks</strong> page and
            <strong> Masters → Task Groups</strong>.
          </p>
        </div>
        <div>
          <Label htmlFor="slot-form-planning">Planning / expected output</Label>
          <Input
            id="slot-form-planning"
            data-testid="slot-form-planning"
            placeholder="Describe what you plan to complete"
            value={planning}
            onChange={(e) => setPlanning(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="slot-form-working">Working</Label>
          <Textarea
            id="slot-form-working"
            data-testid="slot-form-working"
            placeholder="Working"
            rows={2}
            value={working}
            onChange={(e) => setWorking(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="slot-form-progress">Completion %</Label>
          <Input
            id="slot-form-progress"
            data-testid="slot-form-progress"
            placeholder="Completion %"
            type="number"
            min={0}
            max={100}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
          />
        </div>
        <div>
          <Label htmlFor="slot-form-challenges">Challenges</Label>
          <Textarea
            id="slot-form-challenges"
            data-testid="slot-form-challenges"
            placeholder="Challenges"
            rows={2}
            value={challenges}
            onChange={(e) => setChallenges(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="slot-form-save" loading={upsert.isPending}>
            {slot ? 'Save slot' : 'Add slot'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

const HISTORY_FIELDS = [
  { key: 'slot', label: 'Slot' },
  { key: 'planning', label: 'Planning' },
  { key: 'working', label: 'Working' },
  { key: 'progress', label: 'Completion %' },
  { key: 'challenges', label: 'Challenges' },
] as const

function SlotHistoryModal({
  slotId,
  label,
  onClose,
}: {
  slotId: string
  label: string
  onClose: () => void
}) {
  const { data: history = [] } = usePlanningHistory(slotId)
  return (
    <Modal open onClose={onClose} title={`History · ${label}`} testid="planning-history-modal">
      {history.length === 0 ? (
        <p className="text-sm text-slate-500">No edits recorded yet.</p>
      ) : (
        <ul className="space-y-4">
          {history.map((h) => {
            type SlotData = {
              task_name?: string
              slot_label?: string
              progress?: number
              challenges?: string | null
              remarks?: string | null
            }
            const before = h.before_data as SlotData | null
            const after = h.after_data as SlotData | null
            const values: Record<(typeof HISTORY_FIELDS)[number]['key'], ReactNode> = {
              slot: after?.slot_label || before?.slot_label || label,
              planning:
                before?.task_name !== after?.task_name && before?.task_name ? (
                  <>
                    <span className="text-slate-400 line-through">{before.task_name}</span> →{' '}
                    {after?.task_name || '—'}
                  </>
                ) : (
                  after?.task_name || '—'
                ),
              working: after?.remarks || '—',
              progress: `${after?.progress ?? 0}%`,
              challenges: after?.challenges || '—',
            }
            return (
              <li
                key={h.id}
                data-testid="planning-history-entry"
                className="border-brand-200 border-l-2 pl-3 text-sm"
              >
                <dl className="grid grid-cols-[7rem_1fr] gap-y-0.5">
                  {HISTORY_FIELDS.map((f) => (
                    <div key={f.key} className="contents">
                      <dt className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                        {f.label}
                      </dt>
                      <dd className="text-slate-700" data-testid={`history-${f.key}`}>
                        {values[f.key]}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-1 text-xs text-slate-400">
                  {new Date(h.created_at).toLocaleString()}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

/** Shown inside the slot form when the user is at or over task capacity. */
function PlanningCapacityBanner({ userId }: { userId: string }) {
  const { data: open = 0 } = useOpenTaskCount(userId)
  const { data: cap = 25 } = useEffectiveCapacity(userId)
  if (open <= cap) return null
  return (
    <div
      data-testid="planning-capacity-banner"
      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      <span className="font-semibold">Over capacity:</span> you have {open} open tasks (cap {cap}).
      Close or get approvals on some tasks before adding more planning entries.
    </div>
  )
}
