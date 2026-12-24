import { useState } from 'react'
import {
  Download,
  ExternalLink,
  Eye,
  FileUp,
  Link2,
  Paperclip,
  Plus,
  Trash2,
  Video,
} from 'lucide-react'
import {
  COMPLETION_LABEL,
  completionOf,
  getCertificateUrl,
  getTrainingAttachmentUrl,
  isAcknowledged,
  isOverdue,
  useAddTrainingLink,
  useDeleteTrainingAttachment,
  useRemoveCertificate,
  useSaveCertificate,
  useSaveTopic,
  useUpdateAssignmentAdmin,
  useUploadTrainingAttachment,
  type TrainingAssignment,
  type TrainingAttachment,
  type TrainingModule,
  type TrainingTopic,
} from './hooks'
import { buildCertificatePdf, newCertificateNo } from './certificatePdf'
import { todayInTz } from '@/features/attendance/geo'
import { useToast } from '@/components/ui/toast-context'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { formatDate, formatDateTime } from '@/lib/format'

export function CompletionBadge({
  assignment,
  testid,
}: {
  assignment: TrainingAssignment
  testid?: string
}) {
  const c = completionOf(assignment)
  const tone = c === 'completed' ? 'green' : c === 'in_progress' ? 'blue' : 'slate'
  return (
    <Badge tone={tone} data-testid={testid}>
      {COMPLETION_LABEL[c]}
    </Badge>
  )
}

/** Acknowledgement is shown apart from completion; nothing when optional and not given. */
export function AckBadge({
  assignment,
  required,
  testid,
}: {
  assignment: TrainingAssignment
  required: boolean
  testid?: string
}) {
  if (isAcknowledged(assignment))
    return (
      <Badge tone="green" data-testid={testid}>
        Acknowledged
      </Badge>
    )
  if (!required || completionOf(assignment) !== 'completed') return null
  return (
    <Badge tone="amber" data-testid={testid}>
      Ack pending
    </Badge>
  )
}

export function VideoLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="topic-video-link"
      className="text-brand-600 inline-flex max-w-full items-center gap-1 text-xs font-medium hover:underline"
    >
      <Video className="size-3.5 shrink-0" />
      <span className="truncate">{url}</span>
    </a>
  )
}

/** Files and links; links open in a new tab, files through a short-lived link. */
export function MaterialList({
  items,
  canDelete,
  viewTestid = 'attachment-view',
}: {
  items: TrainingAttachment[]
  canDelete?: boolean
  viewTestid?: string
}) {
  const toast = useToast()
  const remove = useDeleteTrainingAttachment()
  const [deleting, setDeleting] = useState<TrainingAttachment | null>(null)
  if (items.length === 0) return null
  return (
    <ul className="space-y-1">
      {items.map((a) => (
        <li
          key={a.id}
          data-testid="attachment-row"
          className="flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1.5 text-sm"
        >
          <span className="flex min-w-0 items-center gap-1.5 text-slate-700">
            {a.url ? (
              <Link2 className="size-3.5 shrink-0 text-slate-400" />
            ) : (
              <Paperclip className="size-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">{a.title}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {a.url ? (
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={viewTestid}
                className="text-brand-600 flex items-center gap-1 text-xs font-medium hover:underline"
              >
                <ExternalLink className="size-3" /> Open
              </a>
            ) : (
              <button
                type="button"
                data-testid={viewTestid}
                className="text-brand-600 flex items-center gap-1 text-xs font-medium hover:underline"
                onClick={async () => {
                  try {
                    const url = await getTrainingAttachmentUrl(a.storage_path ?? '')
                    window.open(url, '_blank', 'noopener')
                  } catch (err) {
                    toast.error('Could not open attachment', (err as Error).message)
                  }
                }}
              >
                <ExternalLink className="size-3" /> View
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                aria-label={`Remove ${a.title}`}
                data-testid="attachment-delete"
                className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                onClick={() => setDeleting(a)}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </span>
        </li>
      ))}
      {deleting && (
        <ConfirmDialog
          title="Remove learning material"
          testid="attachment-delete-dialog"
          confirmLabel="Remove"
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          message={<p>Remove “{deleting.title}” from this training?</p>}
          onConfirm={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                toast.success('Material removed')
                setDeleting(null)
              },
              onError: (err) => toast.error('Remove failed', (err as Error).message),
            })
          }
        />
      )}
    </ul>
  )
}

/** Upload a file or add a link (to the training, or to one topic). */
export function AddMaterial({
  moduleId,
  topicId,
  uploadTestid = 'module-attachment-upload',
}: {
  moduleId: string
  topicId?: string | null
  uploadTestid?: string
}) {
  const toast = useToast()
  const upload = useUploadTrainingAttachment()
  const addLink = useAddTrainingLink()
  const [linkOpen, setLinkOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <label className="text-brand-600 hover:bg-brand-50 cursor-pointer rounded px-2 py-1 text-xs font-medium">
          <FileUp className="mr-1 inline size-3.5" />
          {upload.isPending ? 'Uploading…' : 'Upload file'}
          <input
            type="file"
            data-testid={uploadTestid}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              upload.mutate(
                { moduleId, file, topicId },
                {
                  onSuccess: () => toast.success('Material uploaded'),
                  onError: (err) => toast.error('Upload failed', (err as Error).message),
                },
              )
              e.target.value = ''
            }}
          />
        </label>
        <button
          type="button"
          data-testid="add-material-link"
          className="text-brand-600 hover:bg-brand-50 rounded px-2 py-1 text-xs font-medium"
          onClick={() => setLinkOpen((v) => !v)}
        >
          <Link2 className="mr-1 inline size-3.5" />
          Add link
        </button>
      </div>
      {linkOpen && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 p-2"
          data-testid="material-link-form"
          onSubmit={(e) => {
            e.preventDefault()
            addLink.mutate(
              { moduleId, topicId, title, url },
              {
                onSuccess: () => {
                  toast.success('Link added')
                  setTitle('')
                  setUrl('')
                  setLinkOpen(false)
                },
                onError: (err) => toast.error('Could not add link', (err as Error).message),
              },
            )
          }}
        >
          <Input
            className="h-8 min-w-40 flex-1"
            placeholder="Title (optional)"
            data-testid="material-link-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            className="h-8 min-w-56 flex-[2]"
            placeholder="https://…"
            data-testid="material-link-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <Button
            size="sm"
            type="submit"
            loading={addLink.isPending}
            data-testid="material-link-save"
          >
            Add
          </Button>
        </form>
      )}
    </div>
  )
}

export function TopicModal({
  moduleId,
  existing,
  nextOrder,
  onClose,
}: {
  moduleId: string
  existing: TrainingTopic | null
  nextOrder: number
  onClose: () => void
}) {
  const save = useSaveTopic()
  const toast = useToast()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [content, setContent] = useState(existing?.content ?? '')
  const [videoUrl, setVideoUrl] = useState(existing?.video_url ?? '')
  const badUrl = videoUrl.trim() !== '' && !/^https?:\/\//i.test(videoUrl.trim())
  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? 'Edit topic' : 'New topic'}
      testid="topic-modal"
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (badUrl) return
          save.mutate(
            {
              id: existing?.id,
              moduleId,
              title,
              content,
              videoUrl,
              sortOrder: existing ? undefined : nextOrder,
            },
            {
              onSuccess: () => {
                toast.success(existing ? 'Topic updated' : 'Topic added')
                onClose()
              },
              onError: (err) => toast.error('Save failed', (err as Error).message),
            },
          )
        }}
      >
        <div>
          <Label htmlFor="topic-title">Topic</Label>
          <Input
            id="topic-title"
            data-testid="topic-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="topic-content">Content</Label>
          <Textarea
            id="topic-content"
            data-testid="topic-content-input"
            rows={5}
            placeholder="What this topic covers, steps, notes…"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="topic-video">Video link (optional)</Label>
          <Input
            id="topic-video"
            data-testid="topic-video-input"
            placeholder="https://youtube.com/…"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
          />
          {badUrl && (
            <p className="mt-1 text-xs text-red-600">
              The link must start with http:// or https://
            </p>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Documents and more links can be added to the topic after saving.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="topic-save" loading={save.isPending}>
            {existing ? 'Save' : 'Add topic'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export interface AssignmentView extends TrainingAssignment {
  assignee: { full_name: string; email: string; employee_code?: string | null } | null
}

/** Everything about one employee's training, with assessment and certificate (manager). */
export function AssignmentDetailModal({
  assignment,
  module,
  topics,
  companyName,
  categoryLabel,
  onClose,
}: {
  assignment: AssignmentView
  module: TrainingModule | null
  topics: TrainingTopic[]
  companyName: string
  categoryLabel: (code: string | null | undefined) => string
  onClose: () => void
}) {
  const toast = useToast()
  const update = useUpdateAssignmentAdmin()
  const [dueDate, setDueDate] = useState(assignment.due_date ?? '')
  const [score, setScore] = useState(assignment.assessment_score?.toString() ?? '')
  const [result, setResult] = useState(assignment.assessment_result ?? '')
  const done = new Set(assignment.topics_done ?? [])
  const name = assignment.assignee?.full_name || assignment.assignee?.email || '—'
  const showAssessment =
    !!module?.has_assessment ||
    assignment.assessment_score != null ||
    !!assignment.assessment_result
  const scoreNum = score === '' ? null : Number(score)
  const passMark = module?.pass_mark ?? null

  return (
    <Modal
      open
      onClose={onClose}
      title={`${name} · ${module?.title ?? 'Training'}`}
      testid="assignment-detail-modal"
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <CompletionBadge assignment={assignment} testid="detail-completion" />
          <AckBadge assignment={assignment} required={module?.requires_ack !== false} />
          {isOverdue(assignment) && <Badge tone="red">Overdue</Badge>}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <dt className="text-slate-500">Assigned</dt>
          <dd>{formatDateTime(assignment.assigned_at)}</dd>
          <dt className="text-slate-500">Started</dt>
          <dd>{assignment.started_at ? formatDateTime(assignment.started_at) : '—'}</dd>
          <dt className="text-slate-500">Completed</dt>
          <dd>{assignment.completed_at ? formatDateTime(assignment.completed_at) : '—'}</dd>
          <dt className="text-slate-500">Acknowledged</dt>
          <dd>{assignment.acknowledged_at ? formatDateTime(assignment.acknowledged_at) : '—'}</dd>
          {topics.length > 0 && (
            <>
              <dt className="text-slate-500">Topics done</dt>
              <dd data-testid="detail-topics-done">
                {topics.filter((t) => done.has(t.id)).length} of {topics.length}
              </dd>
            </>
          )}
        </dl>

        <section className="space-y-1" data-testid="detail-learning">
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Learning &amp; practical work
          </h4>
          <p className="whitespace-pre-wrap text-slate-700">
            <span className="font-medium">Learning outcome: </span>
            {assignment.learning_notes || '—'}
          </p>
          <p className="whitespace-pre-wrap text-slate-700">
            <span className="font-medium">Practical working: </span>
            {assignment.practical_work || '—'}
          </p>
          <p className="whitespace-pre-wrap text-slate-700">
            <span className="font-medium">Feedback: </span>
            {assignment.feedback_rating ? `${assignment.feedback_rating}/5 · ` : ''}
            {assignment.feedback || (assignment.feedback_rating ? '' : '—')}
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="ad-due">Complete by</Label>
              <Input
                id="ad-due"
                type="date"
                data-testid="detail-due-date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            {showAssessment && (
              <>
                <div>
                  <Label htmlFor="ad-score">
                    Score{passMark != null ? ` (pass ${passMark})` : ''}
                  </Label>
                  <Input
                    id="ad-score"
                    type="number"
                    min="0"
                    max="100"
                    data-testid="detail-score"
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ad-result">Result</Label>
                  <Input
                    id="ad-result"
                    data-testid="detail-result"
                    placeholder={
                      passMark != null && scoreNum != null
                        ? scoreNum >= passMark
                          ? 'Pass'
                          : 'Fail'
                        : 'Pass / Fail / remarks'
                    }
                    value={result}
                    onChange={(e) => setResult(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          {assignment.assessed_at && (
            <p className="text-xs text-slate-500">
              Assessed {formatDateTime(assignment.assessed_at)}
            </p>
          )}
          <div className="flex justify-end">
            <Button
              size="sm"
              data-testid="detail-save"
              loading={update.isPending}
              onClick={() => {
                const autoResult =
                  !result.trim() && passMark != null && scoreNum != null
                    ? scoreNum >= passMark
                      ? 'Pass'
                      : 'Fail'
                    : result.trim()
                update.mutate(
                  {
                    id: assignment.id,
                    patch: {
                      due_date: dueDate || null,
                      ...(showAssessment
                        ? { assessment_score: scoreNum, assessment_result: autoResult || null }
                        : {}),
                    },
                  },
                  {
                    onSuccess: () => {
                      if (showAssessment) setResult(autoResult)
                      toast.success('Saved')
                    },
                    onError: (err) => toast.error('Save failed', (err as Error).message),
                  },
                )
              }}
            >
              Save
            </Button>
          </div>
        </section>

        <CertificateSection
          assignment={assignment}
          module={module}
          companyName={companyName}
          categoryLabel={categoryLabel}
        />
      </div>
    </Modal>
  )
}

function CertificateSection({
  assignment,
  module,
  companyName,
  categoryLabel,
}: {
  assignment: AssignmentView
  module: TrainingModule | null
  companyName: string
  categoryLabel: (code: string | null | undefined) => string
}) {
  const toast = useToast()
  const save = useSaveCertificate()
  const update = useUpdateAssignmentAdmin()
  const remove = useRemoveCertificate()
  const [issuedAt, setIssuedAt] = useState(assignment.certificate_issued_at ?? todayInTz())
  const [certNo, setCertNo] = useState(
    assignment.certificate_no ?? newCertificateNo(assignment.certificate_issued_at ?? todayInTz()),
  )
  const [confirmRemove, setConfirmRemove] = useState(false)
  const hasFile = !!assignment.certificate_path
  const notify = {
    onError: (err: unknown) => toast.error('Certificate', (err as Error).message),
  }

  function generate() {
    const file = buildCertificatePdf({
      companyName,
      employeeName: assignment.assignee?.full_name || assignment.assignee?.email || 'Employee',
      employeeCode: assignment.assignee?.employee_code ?? null,
      trainingTitle: module?.title ?? 'Training',
      category: module?.category ? categoryLabel(module.category) : null,
      completedOn: assignment.completed_at,
      issuedOn: issuedAt,
      certificateNo: certNo,
      score: assignment.assessment_score,
      result: assignment.assessment_result,
    })
    save.mutate(
      { assignment, file, issuedAt, certificateNo: certNo },
      {
        ...notify,
        onSuccess: () => toast.success(hasFile ? 'Certificate replaced' : 'Certificate generated'),
      },
    )
  }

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
    <section className="space-y-2 border-t border-slate-100 pt-3" data-testid="certificate-section">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Certificate
        </h4>
        {hasFile ? (
          <Badge tone="green" data-testid="certificate-state">
            Issued{' '}
            {assignment.certificate_issued_at ? formatDate(assignment.certificate_issued_at) : ''}
          </Badge>
        ) : assignment.certificate_issued ? (
          <Badge tone="slate" data-testid="certificate-state">
            Marked issued (no file)
          </Badge>
        ) : (
          <Badge tone="slate" data-testid="certificate-state">
            Not issued
          </Badge>
        )}
      </div>
      {completionOf(assignment) !== 'completed' && !hasFile && (
        <p className="text-xs text-amber-700">The training is not completed yet.</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <Label htmlFor="cert-date">Issue date</Label>
          <Input
            id="cert-date"
            type="date"
            data-testid="certificate-issue-date"
            value={issuedAt}
            onChange={(e) => setIssuedAt(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="cert-no">Certificate no.</Label>
          <Input
            id="cert-no"
            data-testid="certificate-no"
            value={certNo}
            onChange={(e) => setCertNo(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          data-testid="certificate-generate"
          loading={save.isPending}
          disabled={!issuedAt}
          onClick={generate}
        >
          <Plus className="size-4" /> {hasFile ? 'Generate again' : 'Generate'}
        </Button>
        <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <FileUp className="size-3.5" /> {hasFile ? 'Replace file' : 'Upload file'}
          <input
            type="file"
            accept="application/pdf,image/*"
            className="hidden"
            data-testid="certificate-upload"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              save.mutate(
                { assignment, file, issuedAt, certificateNo: certNo },
                {
                  ...notify,
                  onSuccess: () =>
                    toast.success(hasFile ? 'Certificate replaced' : 'Certificate uploaded'),
                },
              )
            }}
          />
        </label>
        {hasFile && (
          <>
            <Button
              size="sm"
              variant="outline"
              data-testid="certificate-save-details"
              loading={update.isPending}
              onClick={() =>
                update.mutate(
                  {
                    id: assignment.id,
                    patch: {
                      certificate_issued_at: issuedAt || null,
                      certificate_no: certNo.trim() || null,
                    },
                  },
                  { ...notify, onSuccess: () => toast.success('Certificate details saved') },
                )
              }
            >
              Save details
            </Button>
            <button
              type="button"
              data-testid="certificate-view"
              className="text-brand-600 inline-flex items-center gap-1 text-xs font-medium hover:underline"
              onClick={() => open(false)}
            >
              <Eye className="size-3.5" /> View
            </button>
            <button
              type="button"
              data-testid="certificate-download"
              className="text-brand-600 inline-flex items-center gap-1 text-xs font-medium hover:underline"
              onClick={() => open(true)}
            >
              <Download className="size-3.5" /> Download
            </button>
            <button
              type="button"
              data-testid="certificate-remove"
              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
              onClick={() => setConfirmRemove(true)}
            >
              <Trash2 className="size-3.5" /> Remove
            </button>
          </>
        )}
      </div>
      {hasFile && (
        <p className="text-xs text-slate-500">
          File: {assignment.certificate_name}. A generated certificate shows the date and number it
          was made with; generate again after changing them.
        </p>
      )}
      {confirmRemove && (
        <ConfirmDialog
          title="Remove certificate"
          testid="certificate-remove-dialog"
          confirmLabel="Remove"
          loading={remove.isPending}
          onClose={() => setConfirmRemove(false)}
          message={<p>Remove this certificate? The employee will no longer see it.</p>}
          onConfirm={() =>
            remove.mutate(assignment, {
              ...notify,
              onSuccess: () => {
                toast.success('Certificate removed')
                setConfirmRemove(false)
              },
            })
          }
        />
      )}
    </section>
  )
}
