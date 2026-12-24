import { useState } from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import {
  isOverdue,
  useAssignTraining,
  useCreateModule,
  useDeleteModule,
  useDeleteTopic,
  useModuleAssignments,
  useReorderTopics,
  useTrainingAttachments,
  useTrainingModules,
  useTrainingTopics,
  useUpdateModule,
  type ModuleSettings,
  type TrainingModule,
  type TrainingTopic,
} from './hooks'
import {
  AckBadge,
  AddMaterial,
  AssignmentDetailModal,
  CompletionBadge,
  MaterialList,
  TopicModal,
  VideoLink,
  type AssignmentView,
} from './TrainingParts'
import { TrainingMonitor } from './TrainingMonitor'
import { useDirectory } from '@/features/engagement/hooks'
import { useSlipNames } from '@/features/salary/hooks'
import { todayInTz } from '@/features/attendance/geo'
import { FALLBACK_TRAINING_CATEGORIES, useMasterOptions } from '@/lib/masterOptions'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { cn } from '@/lib/cn'
import { Linkify } from '@/components/ui/Linkify'
import { formatDate } from '@/lib/format'

type Tab = 'modules' | 'monitor'

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function TrainingPage() {
  const { data: modules = [] } = useTrainingModules()
  const categories = useMasterOptions('training_categories', FALLBACK_TRAINING_CATEGORIES)
  const [tab, setTab] = useState<Tab>('modules')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = modules.find((m) => m.id === selectedId) ?? modules[0] ?? null
  const [moduleModal, setModuleModal] = useState<TrainingModule | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [assignModal, setAssignModal] = useState(false)
  const deleteModule = useDeleteModule()
  const toast = useToast()

  return (
    <div data-testid="training-page">
      <PageHeader
        title="Training"
        description="Trainings with topics, videos and materials; assign them, follow learning, assessment and certificates."
        actions={
          <Button data-testid="new-module-button" onClick={() => setModuleModal('new')}>
            <Plus className="size-4" /> New training
          </Button>
        }
      />

      <div className="mb-4 flex gap-1 border-b border-slate-200" role="tablist">
        {(
          [
            ['modules', 'Trainings'],
            ['monitor', 'Monitoring & history'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            data-testid={`training-tab-${key}`}
            onClick={() => setTab(key)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
              tab === key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'monitor' ? (
        <TrainingMonitor modules={modules} categoryLabel={categories.labelOf} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card>
            <CardBody className="space-y-1">
              {modules.length === 0 && (
                <p className="p-2 text-sm text-slate-400" data-testid="modules-empty">
                  No trainings yet.
                </p>
              )}
              {modules.map((m) => (
                <button
                  key={m.id}
                  data-testid="module-item"
                  onClick={() => setSelectedId(m.id)}
                  className={cn(
                    'flex w-full flex-col rounded-lg px-3 py-2 text-left text-sm',
                    selected?.id === m.id ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-100',
                  )}
                >
                  <span className="font-medium">{m.title}</span>
                  <span className="text-xs text-slate-400">
                    {[
                      m.category ? categories.labelOf(m.category) : null,
                      m.is_mandatory === false ? 'Optional' : 'Mandatory',
                      formatDate(m.created_at),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              ))}
            </CardBody>
          </Card>

          {selected && (
            <Card>
              <CardBody className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold text-slate-900" data-testid="module-title">
                    {selected.title}
                  </h2>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="assign-module"
                      onClick={() => setAssignModal(true)}
                    >
                      <UserPlus className="size-4" /> Assign
                    </Button>
                    <button
                      type="button"
                      data-testid="edit-module"
                      aria-label={`Edit training ${selected.title}`}
                      className="hover:text-brand-600 rounded p-1 text-slate-400 hover:bg-slate-100"
                      onClick={() => setModuleModal(selected)}
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      data-testid="delete-module"
                      aria-label={`Delete training ${selected.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>

                <ModuleMeta module={selected} categoryLabel={categories.labelOf} />

                {(selected.objective || selected.expected_outcome) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {selected.objective && (
                      <div data-testid="module-objective">
                        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Objective
                        </h3>
                        <p className="text-sm whitespace-pre-wrap text-slate-700">
                          <Linkify text={selected.objective} />
                        </p>
                      </div>
                    )}
                    {selected.expected_outcome && (
                      <div data-testid="module-outcome">
                        <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Expected outcome
                        </h3>
                        <p className="text-sm whitespace-pre-wrap text-slate-700">
                          <Linkify text={selected.expected_outcome} />
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-sm whitespace-pre-wrap text-slate-700" data-testid="module-body">
                  {selected.body ? <Linkify text={selected.body} /> : 'No overview yet.'}
                </p>

                <TopicsBlock moduleId={selected.id} />
                <AttachmentsBlock moduleId={selected.id} />
                <AssignmentsBlock module={selected} categoryLabel={categories.labelOf} />
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {moduleModal && (
        <ModuleModal
          existing={moduleModal === 'new' ? null : moduleModal}
          supportsSettings={modules.length === 0 || modules.some((m) => 'is_mandatory' in m)}
          categories={categories.options}
          onCreated={(id) => setSelectedId(id)}
          onClose={() => setModuleModal(null)}
        />
      )}
      {confirmDelete && selected && (
        <ConfirmDialog
          title="Delete training"
          testid="delete-module-dialog"
          confirmLabel="Delete training"
          loading={deleteModule.isPending}
          onClose={() => setConfirmDelete(false)}
          message={
            <p>
              Delete <span className="font-semibold text-slate-900">{selected.title}</span> with its
              topics, materials, assignments and certificates? This cannot be undone.
            </p>
          }
          onConfirm={() =>
            deleteModule.mutate(selected.id, {
              onSuccess: () => {
                toast.success('Training deleted')
                setSelectedId(null)
                setConfirmDelete(false)
              },
              onError: (err) => toast.error('Delete failed', (err as Error).message),
            })
          }
        />
      )}
      {assignModal && selected && (
        <AssignModal module={selected} onClose={() => setAssignModal(false)} />
      )}
    </div>
  )
}

function ModuleMeta({
  module,
  categoryLabel,
}: {
  module: TrainingModule
  categoryLabel: (code: string | null | undefined) => string
}) {
  if (!('is_mandatory' in module)) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="module-meta">
      {module.category && <Badge tone="brand">{categoryLabel(module.category)}</Badge>}
      <Badge tone={module.is_mandatory === false ? 'slate' : 'amber'}>
        {module.is_mandatory === false ? 'Optional' : 'Mandatory'}
      </Badge>
      {module.default_days != null && (
        <Badge tone="slate">Complete within {module.default_days} days</Badge>
      )}
      <Badge tone="slate">
        {module.has_assessment
          ? `Assessment${module.pass_mark != null ? ` · pass ${module.pass_mark}` : ''}`
          : 'No assessment'}
      </Badge>
      <Badge tone="slate">
        Acknowledgement {module.requires_ack === false ? 'optional' : 'required'}
      </Badge>
    </div>
  )
}

function TopicsBlock({ moduleId }: { moduleId: string }) {
  const { data: topics = [] } = useTrainingTopics(moduleId)
  const { data: attachments = [] } = useTrainingAttachments(moduleId)
  const reorder = useReorderTopics()
  const remove = useDeleteTopic()
  const toast = useToast()
  const [editing, setEditing] = useState<TrainingTopic | 'new' | null>(null)
  const [deleting, setDeleting] = useState<TrainingTopic | null>(null)

  function move(index: number, by: -1 | 1) {
    const ids = topics.map((t) => t.id)
    const j = index + by
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    reorder.mutate(ids, {
      onError: (err) => toast.error('Could not reorder', (err as Error).message),
    })
  }

  return (
    <div className="border-t border-slate-100 pt-3" data-testid="module-topics">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Topics ({topics.length})</h3>
        <button
          type="button"
          data-testid="add-topic"
          className="text-brand-600 hover:bg-brand-50 rounded px-2 py-1 text-xs font-medium"
          onClick={() => setEditing('new')}
        >
          <Plus className="mr-1 inline size-3.5" />
          Add topic
        </button>
      </div>
      {topics.length === 0 ? (
        <p className="text-xs text-slate-400">
          No topics yet. Break the training into topics with content, a video and materials.
        </p>
      ) : (
        <ol className="space-y-2">
          {topics.map((t, i) => (
            <li
              key={t.id}
              data-testid="topic-row"
              className="rounded-lg border border-slate-200 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">
                  <span className="mr-1.5 text-slate-400">{i + 1}.</span>
                  {t.title}
                </p>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Move up"
                    data-testid="topic-up"
                    disabled={i === 0 || reorder.isPending}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    data-testid="topic-down"
                    disabled={i === topics.length - 1 || reorder.isPending}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit topic ${t.title}`}
                    data-testid="topic-edit"
                    className="hover:text-brand-600 rounded p-1 text-slate-400 hover:bg-slate-100"
                    onClick={() => setEditing(t)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete topic ${t.title}`}
                    data-testid="topic-delete"
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => setDeleting(t)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              {t.content && (
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-600">
                  <Linkify text={t.content} />
                </p>
              )}
              {t.video_url && (
                <div className="mt-1">
                  <VideoLink url={t.video_url} />
                </div>
              )}
              <div className="mt-2 space-y-1">
                <MaterialList items={attachments.filter((a) => a.topic_id === t.id)} canDelete />
                <AddMaterial
                  moduleId={moduleId}
                  topicId={t.id}
                  uploadTestid="topic-material-upload"
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      {editing && (
        <TopicModal
          moduleId={moduleId}
          existing={editing === 'new' ? null : editing}
          nextOrder={(topics.at(-1)?.sort_order ?? 0) + 1}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete topic"
          testid="topic-delete-dialog"
          confirmLabel="Delete topic"
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          message={<p>Delete “{deleting.title}” and its materials?</p>}
          onConfirm={() =>
            remove.mutate(
              {
                id: deleting.id,
                paths: attachments
                  .filter((a) => a.topic_id === deleting.id && a.storage_path)
                  .map((a) => a.storage_path!),
              },
              {
                onSuccess: () => {
                  toast.success('Topic deleted')
                  setDeleting(null)
                },
                onError: (err) => toast.error('Delete failed', (err as Error).message),
              },
            )
          }
        />
      )}
    </div>
  )
}

function AttachmentsBlock({ moduleId }: { moduleId: string }) {
  const { data: attachments = [] } = useTrainingAttachments(moduleId)
  const general = attachments.filter((a) => !a.topic_id)
  return (
    <div className="border-t border-slate-100 pt-3" data-testid="module-attachments">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">Learning materials</h3>
        <AddMaterial moduleId={moduleId} />
      </div>
      {general.length === 0 ? (
        <p className="text-xs text-slate-400">No general materials.</p>
      ) : (
        <MaterialList items={general} canDelete />
      )}
    </div>
  )
}

function AssignmentsBlock({
  module,
  categoryLabel,
}: {
  module: TrainingModule
  categoryLabel: (code: string | null | undefined) => string
}) {
  const { data: assignments = [] } = useModuleAssignments(module.id)
  const { data: topics = [] } = useTrainingTopics(module.id)
  const { data: names } = useSlipNames()
  const [openId, setOpenId] = useState<string | null>(null)
  const open = assignments.find((a) => a.id === openId) ?? null
  const required = module.requires_ack !== false
  const done = assignments.filter((a) => a.status === 'completed' || a.status === 'acknowledged')

  return (
    <div className="border-t border-slate-100 pt-3" data-testid="module-assignments">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Assignments</h3>
        {assignments.length > 0 && (
          <span className="text-xs text-slate-500">
            {done.length} of {assignments.length} completed
          </span>
        )}
      </div>
      {assignments.length === 0 ? (
        <p className="text-xs text-slate-400" data-testid="assignments-empty">
          Not assigned to anyone yet.
        </p>
      ) : (
        <ul className="space-y-1">
          {assignments.map((a) => (
            <li
              key={a.id}
              data-testid={`assignment-row-${a.assignee?.email ?? a.user_id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-slate-100 px-2 py-1.5 text-sm"
            >
              <span className="min-w-32 flex-1 text-slate-700">
                {a.assignee?.full_name || a.assignee?.email || '—'}
              </span>
              <CompletionBadge assignment={a} testid="assignment-completion" />
              <AckBadge assignment={a} required={required} />
              {a.due_date && (
                <span
                  className={cn(
                    'text-xs',
                    isOverdue(a) ? 'font-medium text-red-600' : 'text-slate-500',
                  )}
                >
                  {isOverdue(a) ? 'Overdue · ' : 'By '}
                  {formatDate(a.due_date)}
                </span>
              )}
              {a.assessment_score != null && (
                <span className="text-xs text-slate-600">
                  Score {a.assessment_score}
                  {a.assessment_result ? ` · ${a.assessment_result}` : ''}
                </span>
              )}
              {(a.certificate_path || a.certificate_issued) && (
                <Badge tone="green">Certificate</Badge>
              )}
              <Button
                size="sm"
                variant="outline"
                data-testid="assignment-open"
                onClick={() => setOpenId(a.id)}
              >
                Details
              </Button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <AssignmentDetailModal
          assignment={open as AssignmentView}
          module={module}
          topics={topics}
          companyName={names?.company ?? ''}
          categoryLabel={categoryLabel}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

function ModuleModal({
  existing,
  supportsSettings,
  categories,
  onCreated,
  onClose,
}: {
  existing: TrainingModule | null
  supportsSettings: boolean
  categories: { code: string; name: string }[]
  onCreated: (id: string) => void
  onClose: () => void
}) {
  const create = useCreateModule()
  const update = useUpdateModule()
  const toast = useToast()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [body, setBody] = useState(existing?.body ?? '')
  const [category, setCategory] = useState(existing?.category ?? '')
  const [objective, setObjective] = useState(existing?.objective ?? '')
  const [outcome, setOutcome] = useState(existing?.expected_outcome ?? '')
  const [mandatory, setMandatory] = useState(existing?.is_mandatory !== false)
  const [days, setDays] = useState(existing?.default_days?.toString() ?? '')
  const [assessment, setAssessment] = useState(!!existing?.has_assessment)
  const [passMark, setPassMark] = useState(existing?.pass_mark?.toString() ?? '')
  const [requiresAck, setRequiresAck] = useState(existing?.requires_ack !== false)
  const categoryOptions =
    existing?.category && !categories.some((c) => c.code === existing.category)
      ? [...categories, { code: existing.category, name: existing.category }]
      : categories

  const settings: ModuleSettings | undefined = supportsSettings
    ? {
        category: category || null,
        objective: objective.trim() || null,
        expected_outcome: outcome.trim() || null,
        is_mandatory: mandatory,
        default_days: days === '' ? null : Number(days),
        has_assessment: assessment,
        pass_mark: assessment && passMark !== '' ? Number(passMark) : null,
        requires_ack: requiresAck,
      }
    : undefined

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? 'Edit training' : 'New training'}
      testid="module-modal"
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fail = (err: unknown) => toast.error('Failed', (err as Error).message)
          if (existing)
            update.mutate(
              { id: existing.id, title: title.trim(), body, settings },
              {
                onSuccess: () => {
                  toast.success('Training updated')
                  onClose()
                },
                onError: fail,
              },
            )
          else
            create.mutate(
              { title: title.trim(), body, settings },
              {
                onSuccess: (row) => {
                  toast.success('Training created')
                  if (row?.id) onCreated(row.id)
                  onClose()
                },
                onError: fail,
              },
            )
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <div>
            <Label htmlFor="tm-title">Title</Label>
            <Input
              id="tm-title"
              data-testid="module-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          {supportsSettings && (
            <div>
              <Label htmlFor="tm-category">Category</Label>
              <Select
                id="tm-category"
                data-testid="module-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">— None —</option>
                {categoryOptions.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        {supportsSettings && (
          <>
            <div>
              <Label htmlFor="tm-objective">Objective</Label>
              <Textarea
                id="tm-objective"
                data-testid="module-objective-input"
                rows={2}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="tm-outcome">Expected outcome</Label>
              <Textarea
                id="tm-outcome"
                data-testid="module-outcome-input"
                rows={2}
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              />
            </div>
          </>
        )}
        <div>
          <Label htmlFor="tm-body">Overview</Label>
          <Textarea
            id="tm-body"
            data-testid="module-body-input"
            rows={4}
            placeholder="Introduction and instructions. Add topics, videos and documents after saving."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>
        {supportsSettings && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Training type</Label>
              <div className="mt-1 flex gap-3 text-sm">
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    checked={mandatory}
                    data-testid="module-mandatory"
                    onChange={() => setMandatory(true)}
                  />
                  Mandatory
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    checked={!mandatory}
                    data-testid="module-optional"
                    onChange={() => setMandatory(false)}
                  />
                  Optional
                </label>
              </div>
            </div>
            <div>
              <Label htmlFor="tm-days">Complete within (days)</Label>
              <Input
                id="tm-days"
                type="number"
                min="0"
                max="3650"
                data-testid="module-default-days"
                placeholder="Sets the completion date when assigning"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={assessment}
                  data-testid="module-has-assessment"
                  onChange={(e) => setAssessment(e.target.checked)}
                />
                Has an assessment
              </label>
              {assessment && (
                <Input
                  type="number"
                  min="0"
                  max="100"
                  className="mt-1"
                  placeholder="Pass mark (optional)"
                  data-testid="module-pass-mark"
                  value={passMark}
                  onChange={(e) => setPassMark(e.target.value)}
                />
              )}
            </div>
            <div>
              <Label htmlFor="tm-ack">Acknowledgement</Label>
              <Select
                id="tm-ack"
                data-testid="module-requires-ack"
                value={requiresAck ? 'required' : 'optional'}
                onChange={(e) => setRequiresAck(e.target.value === 'required')}
              >
                <option value="required">Required</option>
                <option value="optional">Optional</option>
              </Select>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid={existing ? 'save-module-submit' : 'create-module-submit'}
            loading={create.isPending || update.isPending}
          >
            {existing ? 'Save' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AssignModal({ module, onClose }: { module: TrainingModule; onClose: () => void }) {
  const { data: directory = [] } = useDirectory()
  const { data: assignments = [] } = useModuleAssignments(module.id)
  const assign = useAssignTraining()
  const toast = useToast()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [dueDate, setDueDate] = useState(
    module.default_days != null ? addDays(todayInTz(), module.default_days) : '',
  )
  const alreadyAssigned = new Set(assignments.map((a) => a.user_id))
  const q = search.trim().toLowerCase()
  const shown = directory.filter((d) => !q || `${d.full_name} ${d.email}`.toLowerCase().includes(q))
  const selectable = shown.filter((d) => !alreadyAssigned.has(d.id))

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <Modal open onClose={onClose} title={`Assign: ${module.title}`} testid="assign-modal">
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="assign-due">Expected completion date</Label>
            <Input
              id="assign-due"
              type="date"
              data-testid="assign-due-date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="assign-search">Find employee</Label>
            <Input
              id="assign-search"
              data-testid="assign-search"
              placeholder="Name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-between text-xs">
          <button
            type="button"
            data-testid="assign-select-all"
            className="text-brand-600 font-medium hover:underline"
            onClick={() => setSelected(new Set(selectable.map((d) => d.id)))}
          >
            Select all shown ({selectable.length})
          </button>
          {selected.size > 0 && (
            <button
              type="button"
              className="text-slate-500 hover:underline"
              onClick={() => setSelected(new Set())}
            >
              Clear ({selected.size})
            </button>
          )}
        </div>
        <div
          className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2"
          data-testid="assign-picker"
        >
          {shown.map((d) => (
            <label
              key={d.id}
              className={cn(
                'flex items-center gap-2 rounded px-1 py-0.5 text-sm',
                alreadyAssigned.has(d.id)
                  ? 'cursor-default text-slate-400'
                  : 'cursor-pointer hover:bg-slate-50',
              )}
            >
              <input
                type="checkbox"
                data-testid={`assign-${d.email}`}
                disabled={alreadyAssigned.has(d.id)}
                checked={alreadyAssigned.has(d.id) || selected.has(d.id)}
                onChange={() => toggle(d.id)}
              />
              {d.full_name || d.email}
              {alreadyAssigned.has(d.id) && <span className="text-xs">(assigned)</span>}
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500">Employees get a notification when assigned.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="assign-submit"
            disabled={selected.size === 0}
            loading={assign.isPending}
            onClick={() =>
              assign.mutate(
                {
                  moduleId: module.id,
                  userIds: [...selected],
                  dueDate: 'is_mandatory' in module ? dueDate || null : null,
                },
                {
                  onSuccess: () => {
                    toast.success('Training assigned')
                    onClose()
                  },
                  onError: (err) => toast.error('Failed', (err as Error).message),
                },
              )
            }
          >
            Assign
          </Button>
        </div>
      </div>
    </Modal>
  )
}
