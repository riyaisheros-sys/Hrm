import { useRef, useState } from 'react'
import { Download, Paperclip, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import {
  getPolicyAttachmentUrl,
  parseAttachments,
  useAddPolicyAttachment,
  useAllPolicies,
  useCreatePolicy,
  useDeletePolicy,
  usePolicyVersions,
  useSetPolicyActive,
  needsAck,
  usePublishVersion,
  useRemovePolicyAttachment,
  useUpdatePolicy,
  type Policy,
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
import { cn } from '@/lib/cn'
import { useMasterItems } from '@/features/admin/masters/hooks'
import { useDepartments, useTeams } from '@/features/admin/hierarchy/hooks'
import { useDesignations } from '@/features/performance/hooks'
import { formatDate } from '@/lib/format'
import {
  AckStatusSection,
  PolicySettingsFields,
  audienceSummary,
  defaultSettings,
  moduleLabel,
} from './PolicyParts'

export function PolicyAdminPage() {
  const { data: policies = [] } = useAllPolicies()
  const setActive = useSetPolicyActive()
  const toast = useToast()
  const { data: departments = [] } = useDepartments()
  const { data: teams = [] } = useTeams()
  const { data: designations = [] } = useDesignations()
  const names = {
    departments: new Map(departments.map((d) => [d.id, d.name])),
    teams: new Map(teams.map((t) => [t.id, t.name])),
    designations: new Map(designations.map((d) => [d.id, d.name])),
  }
  // Settings columns arrive with the policy-management migration.
  const supportsSettings = policies.length === 0 || 'applies_all' in policies[0]
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = policies.find((p) => p.id === selectedId) ?? policies[0] ?? null
  const { data: versions = [] } = usePolicyVersions(selected?.id ?? null)
  const [newOpen, setNewOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Policy | null>(null)

  return (
    <div data-testid="policy-admin-page">
      <PageHeader
        title="Policy Management"
        description="Version-controlled policies: who they apply to, effective date, notifications and employee-wise acknowledgement."
        actions={
          <Button data-testid="new-policy-button" onClick={() => setNewOpen(true)}>
            <Plus className="size-4" /> New policy
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card>
          <CardBody className="space-y-1">
            {policies.map((p) => (
              <button
                key={p.id}
                data-testid={`policy-item-${p.category}`}
                onClick={() => setSelectedId(p.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm',
                  selected?.id === p.id ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-100',
                  !p.is_active && 'opacity-60',
                )}
              >
                <span className="font-medium">{p.title}</span>
                <span className="flex shrink-0 gap-1">
                  {!p.is_active && <Badge tone="slate">Off</Badge>}
                  <Badge tone="brand">v{p.current_version}</Badge>
                </span>
              </button>
            ))}
          </CardBody>
        </Card>

        {selected && (
          <Card>
            <CardBody>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{selected.title}</h2>
                  <div className="mt-1 flex flex-wrap gap-1.5" data-testid="policy-meta">
                    <Badge tone="slate">{selected.category}</Badge>
                    <Badge tone={selected.is_active ? 'green' : 'slate'}>
                      {selected.is_active ? 'Active' : 'Deactivated'}
                    </Badge>
                    {supportsSettings && (
                      <>
                        <Badge tone="brand">Applies to: {audienceSummary(selected, names)}</Badge>
                        {selected.effective_date && (
                          <Badge tone="amber">
                            Effective {formatDate(selected.effective_date)}
                          </Badge>
                        )}
                        <Badge tone="slate">
                          Acknowledgement {needsAck(selected) ? 'required' : 'optional'}
                        </Badge>
                        {selected.module && (
                          <Badge tone="slate">Module: {moduleLabel(selected.module)}</Badge>
                        )}
                      </>
                    )}
                  </div>
                  {!selected.is_active && selected.deactivated_at && (
                    <p className="mt-1 text-xs text-slate-400">
                      Deactivated {formatDate(selected.deactivated_at)}. Employees no longer see it.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="edit-policy-button"
                    onClick={() => {
                      setSelectedId(selected.id)
                      setEditOpen(true)
                    }}
                  >
                    <Pencil className="size-4" /> Edit details
                  </Button>
                  <Button
                    size="sm"
                    data-testid="publish-version-button"
                    onClick={() => {
                      setSelectedId(selected.id)
                      setPublishOpen(true)
                    }}
                    title="Edit the policy text: starts from the current version and publishes it as a new one"
                  >
                    Edit text / new version
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="toggle-policy-active"
                    loading={setActive.isPending}
                    onClick={() =>
                      setActive.mutate(
                        { id: selected.id, active: !selected.is_active },
                        {
                          onSuccess: () =>
                            toast.success(
                              selected.is_active ? 'Policy deactivated' : 'Policy activated',
                            ),
                          onError: (err) => toast.error('Failed', (err as Error).message),
                        },
                      )
                    }
                  >
                    <Power className="size-4" /> {selected.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    data-testid="delete-policy-button"
                    onClick={() => setConfirmDelete(selected)}
                  >
                    <Trash2 className="size-4" /> Delete
                  </Button>
                </div>
              </div>

              {supportsSettings && (
                <AckStatusSection
                  policy={selected}
                  versionId={
                    versions.find((v) => v.version === selected.current_version)?.id ?? null
                  }
                />
              )}

              <AttachmentsSection policy={selected} />

              <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                Version history
              </h3>
              <ul className="space-y-2" data-testid="version-history">
                {versions.length === 0 && (
                  <li className="text-sm text-slate-500">No versions yet.</li>
                )}
                {versions.map((v) => (
                  <li
                    key={v.id}
                    data-testid="version-row"
                    className="rounded-lg border border-slate-100 p-3 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <Badge tone="brand">v{v.version}</Badge>
                      <span className="text-xs text-slate-400">
                        {new Date(v.created_at).toLocaleString()}
                      </span>
                    </div>
                    {v.change_note && (
                      <p className="mt-1 text-xs text-slate-500">{v.change_note}</p>
                    )}
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">{v.content}</p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}
      </div>

      {newOpen && (
        <NewPolicyModal
          supportsSettings={supportsSettings}
          onClose={() => setNewOpen(false)}
          onCreated={(id) => setSelectedId(id)}
        />
      )}
      {editOpen && selected && (
        <NewPolicyModal
          key={selected.id}
          editing={selected}
          supportsSettings={supportsSettings}
          onClose={() => setEditOpen(false)}
        />
      )}
      {publishOpen && selected && (
        <PublishModal
          policyId={selected.id}
          initialContent={
            (versions.find((v) => v.version === selected.current_version) ?? versions[0])
              ?.content ?? ''
          }
          onClose={() => setPublishOpen(false)}
        />
      )}
      {confirmDelete && (
        <DeleteConfirmModal
          policy={confirmDelete}
          onClose={() => setConfirmDelete(null)}
          onDeleted={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

function AttachmentsSection({ policy }: { policy: Policy }) {
  const attachments = parseAttachments(policy.attachments)
  const add = useAddPolicyAttachment()
  const remove = useRemovePolicyAttachment()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  async function openAttachment(path: string) {
    const url = await getPolicyAttachmentUrl(path)
    if (url) window.open(url, '_blank')
    else toast.error('Could not open attachment')
  }

  return (
    <div className="mb-4 rounded-lg border border-slate-100 p-3" data-testid="policy-attachments">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
          <Paperclip className="size-3.5" /> Attachments
        </h3>
        <input
          ref={fileRef}
          type="file"
          data-testid="policy-attachment-input"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            add.mutate(
              { policyId: policy.id, file },
              {
                onSuccess: () => toast.success('Attachment added'),
                onError: (err) => toast.error('Upload failed', (err as Error).message),
              },
            )
            e.target.value = ''
          }}
        />
        <Button
          size="sm"
          variant="outline"
          data-testid="add-attachment-button"
          loading={add.isPending}
          onClick={() => fileRef.current?.click()}
        >
          <Plus className="size-4" /> Add file
        </Button>
      </div>
      {attachments.length === 0 ? (
        <p className="text-xs text-slate-400">No attachments.</p>
      ) : (
        <ul className="space-y-1">
          {attachments.map((a) => (
            <li
              key={a.path}
              data-testid="attachment-row"
              className="flex items-center justify-between rounded-md bg-slate-50 px-2 py-1.5 text-sm"
            >
              <button
                type="button"
                data-testid="attachment-download"
                className="hover:text-brand-600 flex items-center gap-1.5 text-slate-700"
                onClick={() => openAttachment(a.path)}
              >
                <Download className="size-3.5" /> {a.name}
              </button>
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                data-testid="remove-attachment"
                className="text-slate-400 hover:text-red-600"
                onClick={() =>
                  remove.mutate(
                    { policyId: policy.id, path: a.path },
                    {
                      onSuccess: () => toast.success('Attachment removed'),
                      onError: (err) => toast.error('Remove failed', (err as Error).message),
                    },
                  )
                }
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DeleteConfirmModal({
  policy,
  onClose,
  onDeleted,
}: {
  policy: Policy
  onClose: () => void
  onDeleted: () => void
}) {
  const del = useDeletePolicy()
  const toast = useToast()
  return (
    <Modal open onClose={onClose} title="Delete policy" testid="delete-policy-modal">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Delete <span className="font-semibold text-slate-900">{policy.title}</span>? This removes
          all versions and attachments. This action cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            data-testid="confirm-delete-policy"
            loading={del.isPending}
            onClick={() =>
              del.mutate(
                { id: policy.id, attachments: policy.attachments },
                {
                  onSuccess: () => {
                    toast.success('Policy deleted')
                    onDeleted()
                    onClose()
                  },
                  onError: (err) => toast.error('Delete failed', (err as Error).message),
                },
              )
            }
          >
            Delete policy
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function NewPolicyModal({
  onClose,
  editing,
  supportsSettings,
  onCreated,
}: {
  onClose: () => void
  editing?: Policy
  supportsSettings: boolean
  onCreated?: (id: string) => void
}) {
  const create = useCreatePolicy()
  const update = useUpdatePolicy()
  const { data: categoryOptions = [] } = useMasterItems('policy_categories')
  const toast = useToast()
  const [category, setCategory] = useState(editing?.category ?? 'general')
  const [title, setTitle] = useState(editing?.title ?? '')
  const [settings, setSettings] = useState(() => defaultSettings(editing))
  const activeOptions = categoryOptions.filter((item) => item.is_active || item.name === category)

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Edit policy' : 'New policy'}
      testid="policy-modal"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            supportsSettings &&
            !settings.applies_all &&
            !settings.applies_department_ids.length &&
            !settings.applies_team_ids.length &&
            !settings.applies_designation_ids.length &&
            !settings.applies_user_ids.length
          ) {
            toast.error('Who does it apply to?', 'Tick at least one item, or choose Everyone.')
            return
          }
          const extra = supportsSettings ? { settings } : {}
          const fail = (err: unknown) => toast.error('Failed', (err as Error).message)
          if (editing)
            update.mutate(
              { id: editing.id, category, title: title.trim(), ...extra },
              {
                onSuccess: () => {
                  toast.success('Policy saved')
                  onClose()
                },
                onError: fail,
              },
            )
          else
            create.mutate(
              { category, title: title.trim(), ...extra },
              {
                onSuccess: (id) => {
                  toast.success('Policy created', 'Now publish its first version.')
                  onCreated?.(id)
                  onClose()
                },
                onError: fail,
              },
            )
        }}
      >
        <div>
          <Label htmlFor="pol-cat">Category</Label>
          <Select
            id="pol-cat"
            data-testid="policy-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {!activeOptions.some((item) => item.name === category) && (
              <option value={category}>{category}</option>
            )}
            {activeOptions.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="pol-title">Title</Label>
          <Input
            id="pol-title"
            data-testid="policy-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        {supportsSettings && <PolicySettingsFields value={settings} onChange={setSettings} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="create-policy-submit"
            loading={create.isPending || update.isPending}
          >
            {editing ? 'Save' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function PublishModal({
  policyId,
  initialContent,
  onClose,
}: {
  policyId: string
  initialContent: string
  onClose: () => void
}) {
  const publish = usePublishVersion()
  const toast = useToast()
  // Start from the current text so a small correction does not mean retyping.
  const [content, setContent] = useState(initialContent)
  const [changeNote, setChangeNote] = useState('')

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit text and publish a new version"
      testid="publish-modal"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          publish.mutate(
            { policyId, content: content.trim(), changeNote: changeNote.trim() || undefined },
            {
              onSuccess: (r) => {
                toast.success(
                  'Version published',
                  r?.notified ? `${r.notified} employee(s) notified.` : undefined,
                )
                onClose()
              },
              onError: (err) => toast.error('Failed', (err as Error).message),
            },
          )
        }}
      >
        <div>
          <Label htmlFor="pv-content">Content</Label>
          <Textarea
            id="pv-content"
            data-testid="version-content"
            rows={10}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="pv-note">Change note</Label>
          <Input
            id="pv-note"
            data-testid="version-note"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="publish-submit" loading={publish.isPending}>
            Publish
          </Button>
        </div>
      </form>
    </Modal>
  )
}
