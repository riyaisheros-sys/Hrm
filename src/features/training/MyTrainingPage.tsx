import { useState } from 'react'
import { Award, CheckCircle2, Download, Eye, Play, Star } from 'lucide-react'
import {
  isOverdue,
  completionOf,
  getCertificateUrl,
  isAcknowledged,
  useMyTrainings,
  useTrainingAttachments,
  useTrainingTopics,
  useUpdateMyTraining,
  type MyAssignmentRow,
  type TrainingAssignment,
} from './hooks'
import { AckBadge, CompletionBadge, MaterialList, VideoLink } from './TrainingParts'
import { FALLBACK_TRAINING_CATEGORIES, useMasterOptions } from '@/lib/masterOptions'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Label } from '@/components/ui/Label'
import { Textarea } from '@/components/ui/Textarea'
import { ModulePolicyLink } from '@/features/policy/PolicyParts'
import { cn } from '@/lib/cn'
import { Linkify } from '@/components/ui/Linkify'
import { formatDate, formatDateTime } from '@/lib/format'

type View = 'pending' | 'completed' | 'all'

export function MyTrainingPage() {
  const { data: trainings = [], isLoading } = useMyTrainings()
  const categories = useMasterOptions('training_categories', FALLBACK_TRAINING_CATEGORIES)
  const [view, setView] = useState<View>('pending')
  const isDone = (t: MyAssignmentRow) =>
    completionOf(t) === 'completed' && (isAcknowledged(t) || t.module?.requires_ack === false)
  const counts = {
    pending: trainings.filter((t) => !isDone(t)).length,
    completed: trainings.filter(isDone).length,
    all: trainings.length,
  }
  const shown = trainings.filter((t) =>
    view === 'all' ? true : view === 'completed' ? isDone(t) : !isDone(t),
  )

  return (
    <div data-testid="my-training-page">
      <PageHeader
        title="My Training"
        description="Go through each topic, note what you learned and your practical work, then mark it complete."
      />
      <ModulePolicyLink module="training" />

      {!isLoading && trainings.length === 0 ? (
        <EmptyState title="No trainings assigned yet" testid="my-training-empty" />
      ) : (
        <>
          <div className="mb-3 flex gap-1.5" data-testid="my-training-filter">
            {(
              [
                ['pending', 'To do'],
                ['completed', 'Completed (history)'],
                ['all', 'All'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`my-training-view-${key}`}
                onClick={() => setView(key)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium',
                  view === key
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                )}
              >
                {label} ({counts[key]})
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-slate-400">Nothing here.</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {shown.map((t) => (
                <TrainingCard key={t.id} assignment={t} categoryLabel={categories.labelOf} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function TrainingCard({
  assignment,
  categoryLabel,
}: {
  assignment: MyAssignmentRow
  categoryLabel: (code: string | null | undefined) => string
}) {
  const module = assignment.module
  const { data: attachments = [] } = useTrainingAttachments(assignment.module_id)
  const { data: topics = [] } = useTrainingTopics(assignment.module_id)
  const update = useUpdateMyTraining()
  const toast = useToast()
  const [confirmComplete, setConfirmComplete] = useState(false)
  const completion = completionOf(assignment)
  const completed = completion === 'completed'
  const requiresAck = module?.requires_ack !== false
  const done = new Set(assignment.topics_done ?? [])
  const topicsLeft = topics.filter((t) => !done.has(t.id)).length
  const general = attachments.filter((a) => !a.topic_id)

  function save(patch: Partial<TrainingAssignment>, message: string, after?: () => void) {
    update.mutate(
      { id: assignment.id, patch },
      {
        onSuccess: () => {
          toast.success(message)
          after?.()
        },
        onError: (err) => toast.error('Failed', (err as Error).message),
      },
    )
  }

  const startPatch = (): Partial<TrainingAssignment> =>
    completion === 'not_started'
      ? { status: 'in_progress', started_at: assignment.started_at ?? new Date().toISOString() }
      : {}

  function toggleTopic(id: string) {
    const next = new Set(done)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    save(
      { topics_done: [...next], ...startPatch() },
      next.has(id) ? 'Topic done' : 'Topic reopened',
    )
  }

  function complete() {
    const now = new Date().toISOString()
    save(
      {
        status: 'completed',
        completed_at: now,
        started_at: assignment.started_at ?? now,
      },
      'Marked complete',
      () => setConfirmComplete(false),
    )
  }

  return (
    <Card data-testid={`my-training-${module?.title ?? assignment.module_id}`}>
      <CardBody className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-900">{module?.title ?? '—'}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {module?.category && <Badge tone="brand">{categoryLabel(module.category)}</Badge>}
              {module && 'is_mandatory' in module && (
                <Badge tone={module.is_mandatory === false ? 'slate' : 'amber'}>
                  {module.is_mandatory === false ? 'Optional' : 'Mandatory'}
                </Badge>
              )}
              {assignment.due_date && (
                <span
                  className={cn(
                    'text-xs',
                    isOverdue(assignment) ? 'font-medium text-red-600' : 'text-slate-500',
                  )}
                  data-testid="my-training-due"
                >
                  {isOverdue(assignment) ? 'Overdue · was due ' : 'Complete by '}
                  {formatDate(assignment.due_date)}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <CompletionBadge assignment={assignment} testid="my-training-status" />
            <AckBadge assignment={assignment} required={requiresAck} testid="my-training-ack" />
          </div>
        </div>

        {(module?.objective || module?.expected_outcome) && (
          <div className="grid gap-2 rounded-lg bg-slate-50 p-2 text-sm sm:grid-cols-2">
            {module?.objective && (
              <p>
                <span className="block text-xs font-semibold text-slate-500">Objective</span>
                <span className="whitespace-pre-wrap text-slate-700">
                  <Linkify text={module.objective} />
                </span>
              </p>
            )}
            {module?.expected_outcome && (
              <p>
                <span className="block text-xs font-semibold text-slate-500">Expected outcome</span>
                <span className="whitespace-pre-wrap text-slate-700">
                  <Linkify text={module.expected_outcome} />
                </span>
              </p>
            )}
          </div>
        )}

        {module?.body && (
          <p className="text-sm whitespace-pre-wrap text-slate-600">
            <Linkify text={module.body} />
          </p>
        )}

        {topics.length > 0 && (
          <div data-testid="my-training-topics">
            <p className="mb-1 text-xs font-semibold text-slate-500">
              Topics · {topics.length - topicsLeft} of {topics.length} done
            </p>
            <ol className="space-y-2">
              {topics.map((t, i) => (
                <li
                  key={t.id}
                  className="rounded-lg border border-slate-200 p-2"
                  data-testid="my-topic"
                >
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      data-testid="my-topic-done"
                      checked={done.has(t.id)}
                      disabled={update.isPending || completed}
                      onChange={() => toggleTopic(t.id)}
                    />
                    <span
                      className={cn(
                        'text-sm font-medium',
                        done.has(t.id) ? 'text-slate-500 line-through' : 'text-slate-900',
                      )}
                    >
                      {i + 1}. {t.title}
                    </span>
                  </label>
                  {t.content && (
                    <p className="mt-1 ml-6 text-sm whitespace-pre-wrap text-slate-600">
                      <Linkify text={t.content} />
                    </p>
                  )}
                  {t.video_url && (
                    <div className="mt-1 ml-6">
                      <VideoLink url={t.video_url} />
                    </div>
                  )}
                  <div className="mt-1 ml-6">
                    <MaterialList
                      items={attachments.filter((a) => a.topic_id === t.id)}
                      viewTestid="my-attachment-view"
                    />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

        {general.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">Learning materials</p>
            <MaterialList items={general} viewTestid="my-attachment-view" />
          </div>
        )}

        {completion !== 'not_started' && (
          <LearningSection assignment={assignment} readOnly={false} />
        )}

        {(module?.has_assessment ||
          assignment.assessment_score != null ||
          !!assignment.assessment_result) && (
          <div
            className="rounded-lg border border-slate-200 p-2 text-sm"
            data-testid="my-assessment"
          >
            <span className="text-xs font-semibold text-slate-500">Assessment: </span>
            {assignment.assessment_score != null || assignment.assessment_result ? (
              <span className="text-slate-800">
                {[
                  assignment.assessment_score != null
                    ? `Score ${assignment.assessment_score}${module?.pass_mark != null ? ` (pass ${module.pass_mark})` : ''}`
                    : null,
                  assignment.assessment_result,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : (
              <span className="text-slate-500">Not assessed yet</span>
            )}
          </div>
        )}

        <MyCertificate assignment={assignment} />

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
          {completion === 'not_started' && (
            <Button
              size="sm"
              data-testid="start-training"
              loading={update.isPending}
              onClick={() => save(startPatch(), 'Training started')}
            >
              <Play className="size-4" /> Start training
            </Button>
          )}
          {completion === 'in_progress' && (
            <Button
              size="sm"
              data-testid="mark-complete"
              loading={update.isPending}
              onClick={() => (topicsLeft > 0 ? setConfirmComplete(true) : complete())}
            >
              <CheckCircle2 className="size-4" /> Mark complete
            </Button>
          )}
          {completed && (
            <span className="text-xs text-slate-500">
              Completed {assignment.completed_at ? formatDateTime(assignment.completed_at) : ''}
            </span>
          )}
          {completed && !isAcknowledged(assignment) && (
            <Button
              size="sm"
              variant={requiresAck ? 'primary' : 'outline'}
              data-testid="acknowledge-training"
              loading={update.isPending}
              onClick={() =>
                save({ acknowledged_at: new Date().toISOString() }, 'Training acknowledged')
              }
            >
              <CheckCircle2 className="size-4" />{' '}
              {requiresAck ? 'Acknowledge' : 'Acknowledge (optional)'}
            </Button>
          )}
          {isAcknowledged(assignment) && (
            <span className="text-xs text-slate-500" data-testid="my-training-acked-at">
              · Acknowledged{' '}
              {assignment.acknowledged_at ? formatDateTime(assignment.acknowledged_at) : ''}
            </span>
          )}
        </div>
      </CardBody>
      {confirmComplete && (
        <ConfirmDialog
          title="Mark training complete"
          testid="confirm-complete-dialog"
          confirmLabel="Mark complete"
          loading={update.isPending}
          onClose={() => setConfirmComplete(false)}
          message={
            <p>
              {topicsLeft} topic{topicsLeft === 1 ? ' is' : 's are'} not marked done. Mark the
              training complete anyway?
            </p>
          }
          onConfirm={complete}
        />
      )}
    </Card>
  )
}

/** What I learned, practical working update and feedback. */
function LearningSection({
  assignment,
  readOnly,
}: {
  assignment: TrainingAssignment
  readOnly: boolean
}) {
  const update = useUpdateMyTraining()
  const toast = useToast()
  const [notes, setNotes] = useState(assignment.learning_notes ?? '')
  const [practical, setPractical] = useState(assignment.practical_work ?? '')
  const [rating, setRating] = useState(assignment.feedback_rating ?? 0)
  const [feedback, setFeedback] = useState(assignment.feedback ?? '')
  const dirty =
    notes !== (assignment.learning_notes ?? '') ||
    practical !== (assignment.practical_work ?? '') ||
    rating !== (assignment.feedback_rating ?? 0) ||
    feedback !== (assignment.feedback ?? '')

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-2" data-testid="my-learning">
      <div>
        <Label htmlFor={`ln-${assignment.id}`}>What I learned</Label>
        <Textarea
          id={`ln-${assignment.id}`}
          rows={2}
          data-testid="my-learning-notes"
          value={notes}
          disabled={readOnly}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`pw-${assignment.id}`}>Practical working update</Label>
        <Textarea
          id={`pw-${assignment.id}`}
          rows={2}
          data-testid="my-practical-work"
          placeholder="How you used it in your work"
          value={practical}
          disabled={readOnly}
          onChange={(e) => setPractical(e.target.value)}
        />
      </div>
      <div>
        <Label>Feedback on this training</Label>
        <div className="flex items-center gap-0.5" data-testid="my-feedback-rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
              data-testid={`my-feedback-star-${n}`}
              disabled={readOnly}
              onClick={() => setRating(n === rating ? 0 : n)}
              className="p-0.5"
            >
              <Star
                className={cn(
                  'size-5',
                  n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300',
                )}
              />
            </button>
          ))}
        </div>
        <Textarea
          rows={2}
          className="mt-1"
          data-testid="my-feedback-text"
          placeholder="Was it useful? What could be better?"
          value={feedback}
          disabled={readOnly}
          onChange={(e) => setFeedback(e.target.value)}
        />
      </div>
      {!readOnly && (
        <div className="flex items-center justify-end gap-2">
          {assignment.feedback_at && (
            <span className="text-xs text-slate-400">
              Feedback given {formatDateTime(assignment.feedback_at)}
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            data-testid="my-learning-save"
            disabled={!dirty}
            loading={update.isPending}
            onClick={() =>
              update.mutate(
                {
                  id: assignment.id,
                  patch: {
                    learning_notes: notes.trim() || null,
                    practical_work: practical.trim() || null,
                    feedback_rating: rating || null,
                    feedback: feedback.trim() || null,
                  },
                },
                {
                  onSuccess: () => toast.success('Saved'),
                  onError: (err) => toast.error('Save failed', (err as Error).message),
                },
              )
            }
          >
            Save
          </Button>
        </div>
      )}
    </div>
  )
}

function MyCertificate({ assignment }: { assignment: TrainingAssignment }) {
  const toast = useToast()
  if (!assignment.certificate_path && !assignment.certificate_issued) return null
  async function open(download: boolean) {
    try {
      const url = await getCertificateUrl(
        assignment.certificate_path!,
        download ? (assignment.certificate_name ?? 'certificate.pdf') : undefined,
      )
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      toast.error('Could not open certificate', (err as Error).message)
    }
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm"
      data-testid="my-certificate"
    >
      <Award className="size-4 text-emerald-700" />
      <span className="font-medium text-emerald-900">Certificate</span>
      <span className="text-xs text-emerald-800" data-testid="my-certificate-issued">
        {assignment.certificate_issued_at
          ? `Issued ${formatDate(assignment.certificate_issued_at)}`
          : 'Issued'}
        {assignment.certificate_no ? ` · No. ${assignment.certificate_no}` : ''}
      </span>
      {assignment.certificate_path && (
        <span className="ml-auto flex items-center gap-3">
          <button
            type="button"
            data-testid="my-certificate-view"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
            onClick={() => open(false)}
          >
            <Eye className="size-3.5" /> View
          </button>
          <button
            type="button"
            data-testid="my-certificate-download"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
            onClick={() => open(true)}
          >
            <Download className="size-3.5" /> Download
          </button>
        </span>
      )}
    </div>
  )
}
