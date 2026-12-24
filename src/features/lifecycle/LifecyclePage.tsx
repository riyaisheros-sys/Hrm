import { useState } from 'react'
import { CheckCircle2, FileText, Pencil, Plus, Settings2, Tags, Trash2 } from 'lucide-react'
import {
  useAddEvent,
  useClearItem,
  useClearances,
  useDeleteAllEvents,
  useDeleteEvent,
  useLifecycleEvents,
  useResignation,
  useStartExit,
  useUpdateEvent,
  useUndoClearance,
  useUpdateResignation,
  useWithdrawExit,
  type LifecycleEvent,
} from './hooks'
import { useLetterTypes, useTemplates, type OnboardingTemplate } from '@/features/onboarding/hooks'
import { LetterTypesModal } from '@/features/onboarding/LetterTypesModal'
import { TemplateModal } from '@/features/onboarding/TemplateModal'
import { TemplateRowActions } from '@/features/onboarding/TemplateRowActions'
import { useUsers } from '@/features/admin/users/hooks'
import { useToast } from '@/components/ui/toast-context'
import { FALLBACK_EXIT_STATUSES, useMasterOptions, type MasterOption } from '@/lib/masterOptions'
import { DocumentComposer, type ComposerStart } from '@/features/documents/DocumentComposer'
import { DocumentFormatModal } from '@/features/documents/DocumentFormatModal'
import { useDocumentFormat } from '@/features/documents/formatHooks'
import { formatDate } from '@/lib/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'

const EVENT_TYPES = [
  'joining',
  'confirmation',
  'promotion',
  'transfer',
  'department_change',
  'salary_revision',
  'exit',
]

export function LifecyclePage() {
  const { data: users = [] } = useUsers()
  const [employeeId, setEmployeeId] = useState('')
  const effectiveUser = employeeId || users[0]?.id || ''
  const employee = users.find((u) => u.id === effectiveUser)
  const { data: events = [] } = useLifecycleEvents(effectiveUser)
  const { data: resignation } = useResignation(effectiveUser)
  const { data: clearances = [] } = useClearances(resignation?.id ?? null)
  const addEvent = useAddEvent()
  const startExit = useStartExit()
  const clearItem = useClearItem()
  const updateExit = useUpdateResignation()
  const exitStatuses = useMasterOptions('exit_statuses', FALLBACK_EXIT_STATUSES)
  const withdrawExit = useWithdrawExit()
  const undoClear = useUndoClearance()
  const [editExit, setEditExit] = useState(false)
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const deleteEvent = useDeleteEvent()
  const deleteAllEvents = useDeleteAllEvents()
  const toast = useToast()

  const [eventType, setEventType] = useState('promotion')
  const [eventDate, setEventDate] = useState('')
  const [eventNote, setEventNote] = useState('')
  const [exitDate, setExitDate] = useState('')
  const [tplOpen, setTplOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<LifecycleEvent | null>(null)
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<LifecycleEvent | null>(null)
  const [confirmClearTimeline, setConfirmClearTimeline] = useState(false)
  const { data: exitLetterTypes } = useLetterTypes('exit')
  const exitDocTypes = exitLetterTypes?.types ?? []
  const exitTypeName = new Map(exitDocTypes.map((d) => [d.code, d.name]))
  const { data: exitTemplates = [] } = useTemplates(
    exitLetterTypes ? exitDocTypes.map((d) => d.code) : null,
  )
  const [exitTypesOpen, setExitTypesOpen] = useState(false)

  const { data: docFormat } = useDocumentFormat()
  const [composer, setComposer] = useState<{
    templateId?: string
    start?: ComposerStart
  } | null>(null)
  const [formatOpen, setFormatOpen] = useState(false)
  const lastDay = resignation?.last_working_date ? formatDate(resignation.last_working_date) : '—'
  const letterSeed: Record<string, string> = {
    full_name: employee?.full_name ?? '',
    employee_code: employee?.employee_code ?? '',
    email: employee?.email ?? '',
    phone: employee?.phone ?? '',
    date: formatDate(new Date().toISOString().slice(0, 10)),
    last_working_date: resignation?.last_working_date ? lastDay : '',
  }

  function genFromTemplate(tpl: OnboardingTemplate) {
    setComposer({ templateId: tpl.id })
  }

  /** Ready-made exit letters on the company format, editable before saving. */
  function genDoc(kind: 'Experience Letter' | 'Relieving Letter' | 'No-Due Certificate') {
    const name = employee?.full_name || 'the employee'
    const code = employee?.employee_code ? ` (Employee code ${employee.employee_code})` : ''
    const company = docFormat?.company_name || 'the company'
    const text: Record<typeof kind, { docType: string; body: string }> = {
      'Experience Letter': {
        docType: 'experience',
        body: `To whom it may concern,\n\nThis is to certify that ${name}${code} was associated with ${company}. Their last working day was ${lastDay}.\n\nDuring their tenure we found them sincere and hardworking. We wish them the very best in their future endeavours.`,
      },
      'Relieving Letter': {
        docType: 'relieving',
        body: `Dear ${name},\n\nThis is to confirm that your resignation has been accepted and you are relieved from your duties at ${company} with effect from ${lastDay}.\n\nWe thank you for your contribution and wish you success in the future.`,
      },
      'No-Due Certificate': {
        docType: 'no_due',
        body: `This is to certify that ${name}${code} has no dues pending with ${company} as of ${lastDay}, and all company property issued to them has been returned.`,
      },
    }
    setComposer({ start: { title: kind, body: text[kind].body, docType: text[kind].docType } })
  }

  return (
    <div data-testid="lifecycle-page">
      <PageHeader
        title="Employee Lifecycle"
        description="Timeline of events and exit management."
      />

      <div className="mb-4">
        <Label htmlFor="lc-emp">Employee</Label>
        <Select
          id="lc-emp"
          data-testid="lifecycle-employee-select"
          value={effectiveUser}
          onChange={(e) => setEmployeeId(e.target.value)}
          className="w-64"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name || u.email}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardBody>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                Timeline
              </h2>
              {events.length > 0 && (
                <button
                  data-testid="clear-timeline"
                  className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600"
                  onClick={() => setConfirmClearTimeline(true)}
                >
                  <Trash2 className="size-3.5" /> Clear all
                </button>
              )}
            </div>
            <form
              className="mb-4 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                addEvent.mutate(
                  { employeeId: effectiveUser, eventType, eventDate, note: eventNote },
                  {
                    onSuccess: () => {
                      toast.success('Event added')
                      setEventDate('')
                      setEventNote('')
                    },
                    onError: (err) => toast.error('Failed', (err as Error).message),
                  },
                )
              }}
            >
              <Select
                data-testid="event-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="h-9 w-40"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
              <Input
                data-testid="event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
                className="h-9 w-40"
              />
              <Input
                data-testid="event-remarks"
                value={eventNote}
                onChange={(e) => setEventNote(e.target.value)}
                placeholder="Reason / remarks"
                required
                className="h-9 w-52"
              />
              <Button type="submit" size="sm" data-testid="add-event" loading={addEvent.isPending}>
                <Plus className="size-4" /> Add
              </Button>
            </form>
            <ol className="space-y-2" data-testid="timeline">
              {events.length === 0 && <li className="text-sm text-slate-500">No events yet.</li>}
              {events.map((ev) => (
                <li
                  key={ev.id}
                  data-testid="timeline-event"
                  className="border-brand-200 border-l-2 pl-3"
                >
                  <p className="flex items-center gap-1 text-sm font-medium text-slate-800">
                    <Badge tone="brand">{ev.event_type}</Badge>{' '}
                    <span className="ml-1">{ev.event_date}</span>
                    <span className="ml-auto flex items-center">
                      <button
                        data-testid="edit-event"
                        aria-label={`Edit ${ev.event_type} event`}
                        title="Edit this event"
                        className="hover:text-brand-700 hover:bg-brand-50 flex items-center gap-1 rounded px-1.5 py-1 text-xs font-normal text-slate-500"
                        onClick={() => setEditingEvent(ev)}
                      >
                        <Pencil className="size-3.5" /> Edit
                      </button>
                      <button
                        data-testid="delete-event"
                        aria-label={`Delete ${ev.event_type} event`}
                        title="Delete this event"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setConfirmDeleteEvent(ev)}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </span>
                  </p>
                  {ev.note && <p className="text-xs text-slate-500">{ev.note}</p>}
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
              Exit management
            </h2>
            {!resignation ? (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  startExit.mutate(
                    { employeeId: effectiveUser, lastWorkingDate: exitDate },
                    {
                      onSuccess: () => toast.success('Exit initiated'),
                      onError: (err) => toast.error('Failed', (err as Error).message),
                    },
                  )
                }}
              >
                <div>
                  <Label className="text-xs">Last working day</Label>
                  <Input
                    data-testid="exit-date"
                    type="date"
                    value={exitDate}
                    onChange={(e) => setExitDate(e.target.value)}
                    required
                    className="w-44"
                  />
                </div>
                <Button type="submit" data-testid="start-exit" loading={startExit.isPending}>
                  Start exit
                </Button>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-600">
                    Last working day: <strong>{resignation.last_working_date}</strong> ·{' '}
                    <Badge tone={resignation.status === 'completed' ? 'green' : 'amber'}>
                      {exitStatuses.labelOf(resignation.status)}
                    </Badge>
                    {resignation.reason && (
                      <span className="block text-xs text-slate-500">
                        Reason: {resignation.reason}
                      </span>
                    )}
                  </p>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="edit-exit"
                      onClick={() => setEditExit(true)}
                    >
                      <Pencil className="size-3.5" /> Edit exit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="withdraw-exit"
                      onClick={() => setConfirmWithdraw(true)}
                    >
                      <Trash2 className="size-3.5" /> Withdraw
                    </Button>
                  </div>
                </div>
                <ul className="space-y-1" data-testid="clearances">
                  {clearances.map((c) => (
                    <li
                      key={c.id}
                      data-testid="clearance-row"
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"
                    >
                      <span className="capitalize">{c.clearance_type}</span>
                      {c.status === 'cleared' ? (
                        <span className="flex items-center gap-2">
                          <Badge tone="green">
                            <CheckCircle2 className="mr-1 inline size-3" />
                            cleared
                          </Badge>
                          <button
                            type="button"
                            data-testid="undo-clearance"
                            className="text-xs text-slate-500 hover:text-red-600 hover:underline"
                            onClick={() =>
                              undoClear.mutate(c.id, {
                                onSuccess: () => toast.success('Marked as pending again'),
                                onError: (err) =>
                                  toast.error('Could not undo', (err as Error).message),
                              })
                            }
                          >
                            Undo
                          </button>
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid="clear-button"
                          loading={clearItem.isPending}
                          onClick={() =>
                            clearItem.mutate(c.id, { onSuccess: () => toast.success('Cleared') })
                          }
                        >
                          Mark cleared
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="generate-experience"
                    onClick={() => genDoc('Experience Letter')}
                  >
                    <FileText className="size-4" /> Experience
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="generate-relieving"
                    onClick={() => genDoc('Relieving Letter')}
                  >
                    <FileText className="size-4" /> Relieving
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="generate-nodue"
                    onClick={() => genDoc('No-Due Certificate')}
                  >
                    <FileText className="size-4" /> No-Due
                  </Button>
                </div>
              </>
            )}

            <div className="border-t border-slate-100 pt-3" data-testid="exit-templates">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">Exit document templates</h3>
                <span className="flex gap-2">
                  {exitLetterTypes?.managed && (
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="exit-letter-types-button"
                      onClick={() => setExitTypesOpen(true)}
                    >
                      <Tags className="size-4" /> Document types
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="exit-document-format"
                    onClick={() => setFormatOpen(true)}
                  >
                    <Settings2 className="size-4" /> Company format
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="new-exit-template"
                    onClick={() => setTplOpen(true)}
                  >
                    <Plus className="size-4" /> New template
                  </Button>
                </span>
              </div>
              {exitTemplates.length === 0 ? (
                <p className="text-xs text-slate-400" data-testid="exit-templates-empty">
                  No exit templates yet — create experience, relieving or no-due letter templates.
                </p>
              ) : (
                <ul className="space-y-2">
                  {exitTemplates.map((t) => (
                    <li
                      key={t.id}
                      data-testid="exit-template-row"
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2 text-sm"
                    >
                      <span className="flex items-center gap-2">
                        <Badge tone="slate">{exitTypeName.get(t.doc_type) ?? t.doc_type}</Badge>
                        {t.title}
                      </span>
                      <span className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid={`generate-exit-${t.doc_type}`}
                          disabled={!employee}
                          onClick={() => genFromTemplate(t)}
                        >
                          <FileText className="size-4" /> Generate
                        </Button>
                        <TemplateRowActions template={t} docTypes={exitDocTypes} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {tplOpen && (
        <TemplateModal
          docTypes={exitDocTypes}
          title="New exit document template"
          onClose={() => setTplOpen(false)}
        />
      )}
      {exitTypesOpen && <LetterTypesModal stage="exit" onClose={() => setExitTypesOpen(false)} />}
      {formatOpen && <DocumentFormatModal onClose={() => setFormatOpen(false)} />}
      {composer && employee && (
        <DocumentComposer
          employee={employee}
          templates={exitTemplates}
          initialTemplateId={composer.templateId}
          start={composer.start}
          seed={letterSeed}
          docTypes={exitDocTypes}
          canAttach
          onClose={() => setComposer(null)}
        />
      )}
      {editingEvent && (
        <EditEventModal event={editingEvent} onClose={() => setEditingEvent(null)} />
      )}
      {editExit && resignation && (
        <EditExitModal
          resignation={resignation}
          statuses={exitStatuses.options}
          labelOf={exitStatuses.labelOf}
          saving={updateExit.isPending}
          onClose={() => setEditExit(false)}
          onSave={(values) =>
            updateExit.mutate(
              { id: resignation.id, ...values },
              {
                onSuccess: () => {
                  toast.success('Exit updated')
                  setEditExit(false)
                },
                onError: (err) => toast.error('Could not update', (err as Error).message),
              },
            )
          }
        />
      )}
      {confirmWithdraw && resignation && (
        <ConfirmDialog
          title="Withdraw exit"
          testid="withdraw-exit-dialog"
          confirmLabel="Withdraw exit"
          loading={withdrawExit.isPending}
          onClose={() => setConfirmWithdraw(false)}
          message={
            <p>
              Withdraw the exit of{' '}
              <span className="font-semibold text-slate-900">
                {employee?.full_name || employee?.email}
              </span>{' '}
              (last working day {resignation.last_working_date})? The clearance checklist is removed
              too. Timeline events stay.
            </p>
          }
          onConfirm={() =>
            withdrawExit.mutate(resignation.id, {
              onSuccess: () => {
                toast.success('Exit withdrawn')
                setConfirmWithdraw(false)
              },
              onError: (err) => toast.error('Could not withdraw', (err as Error).message),
            })
          }
        />
      )}
      {confirmDeleteEvent && (
        <ConfirmDialog
          title="Delete event"
          testid="delete-event-dialog"
          confirmLabel="Delete event"
          loading={deleteEvent.isPending}
          onClose={() => setConfirmDeleteEvent(null)}
          message={
            <p>
              Delete the{' '}
              <span className="font-semibold text-slate-900">{confirmDeleteEvent.event_type}</span>{' '}
              event dated{' '}
              <span className="font-semibold text-slate-900">{confirmDeleteEvent.event_date}</span>{' '}
              from{' '}
              <span className="font-semibold text-slate-900">
                {employee?.full_name || 'this employee'}
              </span>
              &rsquo;s timeline? This action cannot be undone.
            </p>
          }
          onConfirm={() =>
            deleteEvent.mutate(confirmDeleteEvent.id, {
              onSuccess: () => {
                toast.success('Event deleted')
                setConfirmDeleteEvent(null)
              },
              onError: (err) => toast.error('Delete failed', (err as Error).message),
            })
          }
        />
      )}
      {confirmClearTimeline && (
        <ConfirmDialog
          title="Clear timeline"
          testid="clear-timeline-dialog"
          confirmLabel="Delete all events"
          loading={deleteAllEvents.isPending}
          onClose={() => setConfirmClearTimeline(false)}
          message={
            <p>
              Delete all <span className="font-semibold text-slate-900">{events.length}</span>{' '}
              timeline event
              {events.length === 1 ? '' : 's'} for{' '}
              <span className="font-semibold text-slate-900">
                {employee?.full_name || 'this employee'}
              </span>
              ? Exit management records are not affected. This action cannot be undone.
            </p>
          }
          onConfirm={() =>
            deleteAllEvents.mutate(effectiveUser, {
              onSuccess: () => {
                toast.success('Timeline cleared')
                setConfirmClearTimeline(false)
              },
              onError: (err) => toast.error('Delete failed', (err as Error).message),
            })
          }
        />
      )}
    </div>
  )
}

function EditExitModal({
  resignation,
  statuses,
  labelOf,
  saving,
  onClose,
  onSave,
}: {
  resignation: { last_working_date: string; reason: string | null; status: string }
  statuses: MasterOption[]
  labelOf: (code: string) => string
  saving: boolean
  onClose: () => void
  onSave: (values: { lastWorkingDate: string; reason: string; status: string }) => void
}) {
  const [date, setDate] = useState(resignation.last_working_date)
  const [reason, setReason] = useState(resignation.reason ?? '')
  const [status, setStatus] = useState(resignation.status)
  // A status turned off in the master still shows for the exit that has it.
  const choices = statuses.some((s) => s.code === resignation.status)
    ? statuses
    : [...statuses, { code: resignation.status, name: labelOf(resignation.status) }]
  return (
    <Modal open onClose={onClose} title="Edit exit" testid="edit-exit-modal">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ lastWorkingDate: date, reason, status })
        }}
      >
        <div>
          <Label htmlFor="exit-edit-date">Last working day</Label>
          <Input
            id="exit-edit-date"
            data-testid="edit-exit-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="exit-edit-status">Status</Label>
          <Select
            id="exit-edit-status"
            data-testid="edit-exit-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {choices.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
          <p className="mt-1 text-xs text-slate-500">
            Statuses are managed in Centralized Masters → Exit Statuses.
          </p>
        </div>
        <div>
          <Label htmlFor="exit-edit-reason">Reason</Label>
          <Textarea
            id="exit-edit-reason"
            data-testid="edit-exit-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-exit" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function EditEventModal({ event, onClose }: { event: LifecycleEvent; onClose: () => void }) {
  const update = useUpdateEvent()
  const toast = useToast()
  const [eventType, setEventType] = useState(event.event_type)
  const [eventDate, setEventDate] = useState(event.event_date)
  const [note, setNote] = useState(event.note ?? '')

  return (
    <Modal open onClose={onClose} title="Edit lifecycle event" testid="edit-event-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate(
            { id: event.id, eventType, eventDate, note },
            {
              onSuccess: () => {
                toast.success('Event updated')
                onClose()
              },
              onError: (err) => toast.error('Update failed', (err as Error).message),
            },
          )
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="ee-type">Event type</Label>
            <Select
              id="ee-type"
              data-testid="edit-event-type"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ee-date">Date</Label>
            <Input
              id="ee-date"
              data-testid="edit-event-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <Label htmlFor="ee-note">Note</Label>
          <Input
            id="ee-note"
            data-testid="edit-event-note"
            placeholder="Optional note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-event" loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
