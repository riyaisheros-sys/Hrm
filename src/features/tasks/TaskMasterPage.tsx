import { useMemo, useState } from 'react'
import { Pencil, Plus, Repeat, Sparkles, Trash2, Users } from 'lucide-react'
import { useProfile } from '@/features/rbac/profile-context'
import { useUsers } from '@/features/admin/users/hooks'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/cn'
import { useTaskCategories, type TaskNature } from './hooks'
import {
  groupFitsType,
  useAddTaskGroup,
  useDeleteTaskTemplate,
  useSaveTaskTemplate,
  useSetGroupType,
  useTaskTemplates,
  type TaskTemplate,
} from './taskMaster'
import { syncSummary } from './syncSummary'

const TYPES: { value: TaskNature; label: string; hint: string }[] = [
  { value: 'new', label: 'New tasks', hint: 'One-off work. Closes when it is done.' },
  {
    value: 'routine',
    label: 'Routine tasks',
    hint: 'Daily work. "Done today" is recorded each day.',
  },
]

/**
 * Centralized Masters → Task master: Task type (New / Routine) → task groups
 * under it → tasks under each group → who gets each task. A task with people
 * ticked is put into each of their Tasks lists (client, 30 Dec).
 */
export function TaskMasterPage() {
  const { hasPermission } = useProfile()
  const canManage = hasPermission('tasks.manage')
  const toast = useToast()
  const { data: allGroups = [] } = useTaskCategories()
  const { data: master } = useTaskTemplates()
  const { data: users = [] } = useUsers()
  const people = useMemo(
    () =>
      users
        .filter((u) => u.status !== 'inactive')
        .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email)),
    [users],
  )
  const nameById = useMemo(() => new Map(users.map((u) => [u.id, u.full_name || u.email])), [users])
  const templates = useMemo(() => master?.templates ?? [], [master])
  const supported = master?.supported ?? true
  const syncs = master?.syncs ?? true

  const [type, setType] = useState<TaskNature>('new')
  const [pickedGroupId, setPickedGroupId] = useState<string | null>(null)
  const groups = allGroups.filter((g) => groupFitsType(g.nature, type))
  const group = groups.find((g) => g.id === pickedGroupId) ?? groups[0] ?? null
  // Master tasks have their own type: a group under both types lists the
  // ones of the type picked above.
  const tasksIn = (groupId: string) =>
    templates.filter((t) => t.category_id === groupId && (!syncs || t.nature === type))
  const groupTasks = group ? tasksIn(group.id) : []

  const setGroupType = useSetGroupType()
  const addGroup = useAddTaskGroup()
  const removeTemplate = useDeleteTaskTemplate()
  const [newGroup, setNewGroup] = useState('')
  const [editing, setEditing] = useState<TaskTemplate | 'new' | null>(null)
  const [deleting, setDeleting] = useState<TaskTemplate | null>(null)

  const typeLabel = TYPES.find((t) => t.value === type)!.label

  return (
    <div data-testid="tm-page">
      <PageHeader
        title="Task master"
        description="Task types → task groups → tasks, and who each task is for. The New task form follows this."
      />

      {!supported && (
        <p
          data-testid="tm-unsupported"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          The task master is waiting for a database update. Task groups can be typed once it is
          applied.
        </p>
      )}

      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        {TYPES.map((t) => {
          const groupCount = allGroups.filter((g) => groupFitsType(g.nature, t.value)).length
          const active = type === t.value
          return (
            <button
              key={t.value}
              type="button"
              data-testid={`tm-type-${t.value}`}
              onClick={() => {
                setType(t.value)
                setPickedGroupId(null)
                setEditing(null)
              }}
              className={cn(
                'flex items-start gap-3 rounded-xl border px-4 py-3 text-left',
                active
                  ? 'border-brand-400 bg-brand-50 ring-brand-300 ring-1'
                  : 'hover:border-brand-300 border-slate-200 bg-white',
              )}
            >
              {t.value === 'routine' ? (
                <Repeat className="mt-0.5 size-4 text-sky-600" />
              ) : (
                <Sparkles className="text-brand-600 mt-0.5 size-4" />
              )}
              <span>
                <span className="block text-sm font-semibold text-slate-900">{t.label}</span>
                <span className="block text-xs text-slate-500">
                  {t.hint} · {groupCount} group{groupCount === 1 ? '' : 's'}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card>
          <CardBody className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Task groups · {typeLabel}</h2>
            {groups.length === 0 ? (
              <p className="text-xs text-slate-500">
                No groups under {typeLabel.toLowerCase()} yet.
              </p>
            ) : (
              <ul className="space-y-1" data-testid="tm-groups">
                {groups.map((g) => {
                  const count = tasksIn(g.id).length
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        data-testid="tm-group"
                        data-name={g.name}
                        onClick={() => {
                          setPickedGroupId(g.id)
                          setEditing(null)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-sm',
                          group?.id === g.id
                            ? 'border-brand-400 bg-brand-50 text-brand-800'
                            : 'hover:border-brand-300 border-slate-200 bg-white text-slate-700',
                        )}
                      >
                        <span className="min-w-0 truncate font-medium">{g.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {!g.nature && (
                            <span className="rounded bg-amber-50 px-1 text-[10px] text-amber-700">
                              both types
                            </span>
                          )}
                          <span className="text-xs text-slate-400">{count}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {groups.some((g) => !g.nature) && (
              <p className="text-[11px] text-slate-500">
                Groups marked “both types” have no task type yet and show under New and Routine.
              </p>
            )}
            {canManage && supported && (
              <form
                className="flex gap-2 border-t border-slate-100 pt-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!newGroup.trim()) return
                  addGroup.mutate(
                    { name: newGroup, nature: type, sort_order: allGroups.length + 1 },
                    {
                      onSuccess: (id) => {
                        toast.success('Task group added', `${newGroup.trim()} · ${typeLabel}`)
                        setNewGroup('')
                        setPickedGroupId(id)
                      },
                      onError: (err) =>
                        toast.error('Could not add the group', (err as Error).message),
                    },
                  )
                }}
              >
                <Input
                  data-testid="tm-add-group-input"
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value)}
                  placeholder={`New group under ${typeLabel.toLowerCase()}`}
                />
                <Button
                  type="submit"
                  size="sm"
                  data-testid="tm-add-group-save"
                  loading={addGroup.isPending}
                  disabled={!newGroup.trim()}
                >
                  <Plus className="size-4" /> Add
                </Button>
              </form>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-3">
            {!group ? (
              <p className="text-sm text-slate-500">Pick or add a task group.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900" data-testid="tm-group-title">
                    Tasks in {group.name}
                  </h2>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="tm-group-type" className="mb-0 text-xs text-slate-500">
                      Task type
                    </Label>
                    <Select
                      id="tm-group-type"
                      data-testid="tm-group-type-select"
                      className="h-8 w-40 text-xs"
                      value={group.nature ?? ''}
                      disabled={!canManage || !supported || setGroupType.isPending}
                      onChange={(e) => {
                        const nature = (e.target.value || null) as TaskNature | null
                        setGroupType.mutate(
                          { id: group.id, nature },
                          {
                            onSuccess: () =>
                              toast.success(
                                'Task type saved',
                                `${group.name} is now under ${
                                  nature
                                    ? `${TYPES.find((t) => t.value === nature)!.label}; its tasks are ${TYPES.find((t) => t.value === nature)!.label.toLowerCase()} too`
                                    : 'both types'
                                }.`,
                              ),
                            onError: (err) =>
                              toast.error('Could not change the task type', (err as Error).message),
                          },
                        )
                      }}
                    >
                      <option value="new">New tasks</option>
                      <option value="routine">Routine tasks</option>
                      <option value="">Both (not set)</option>
                    </Select>
                  </div>
                </div>

                {canManage && supported && editing === null && (
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="tm-task-add"
                    onClick={() => setEditing('new')}
                  >
                    <Plus className="size-4" /> Add task to {group.name}
                  </Button>
                )}

                {editing !== null && (
                  <TemplateForm
                    key={editing === 'new' ? 'new' : editing.id}
                    group={group}
                    groups={allGroups}
                    type={type}
                    syncs={syncs}
                    initial={editing === 'new' ? null : editing}
                    nextOrder={groupTasks.length + 1}
                    people={people}
                    onDone={() => setEditing(null)}
                  />
                )}

                {groupTasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                    No tasks in this group yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {groupTasks.map((t) => (
                      <li
                        key={t.id}
                        data-testid="tm-task-row"
                        data-title={t.title}
                        className={cn(
                          'flex items-start gap-3 px-3 py-2',
                          !t.is_active && 'opacity-60',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">{t.title}</span>
                            {!t.is_active && (
                              <span className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-500">
                                inactive
                              </span>
                            )}
                          </div>
                          {t.description && (
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                              {t.description}
                            </p>
                          )}
                          <p
                            className="mt-1 flex items-center gap-1 text-[11px] text-slate-500"
                            data-testid="tm-task-users"
                          >
                            <Users className="size-3" />
                            {t.userIds.length === 0
                              ? syncs
                                ? 'Everyone · offered in the New task form only'
                                : 'Everyone'
                              : `${syncs && t.is_active ? 'In Tasks for ' : ''}${t.userIds
                                  .map((id) => nameById.get(id) ?? 'Unknown')
                                  .join(', ')}`}
                          </p>
                        </div>
                        {canManage && supported && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              data-testid="tm-task-edit"
                              aria-label={`Edit ${t.title}`}
                              onClick={() => setEditing(t)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              data-testid="tm-task-delete"
                              aria-label={`Delete ${t.title}`}
                              onClick={() => setDeleting(t)}
                              className="rounded p-1 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {deleting && (
        <ConfirmDialog
          title="Delete task"
          testid="tm-delete-confirm"
          message={
            <p>
              Delete <span className="font-semibold text-slate-900">{deleting.title}</span> from the
              task master?{' '}
              {syncs
                ? 'Its tasks that nobody has started are removed from people’s Tasks lists. Tasks someone has accepted, started, planned or finished stay with them.'
                : 'Tasks already created with this name stay as they are.'}
            </p>
          }
          confirmLabel="Delete"
          loading={removeTemplate.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            removeTemplate.mutate(deleting.id, {
              onSuccess: (sync) => {
                const summary = syncSummary(sync)
                toast.success(
                  'Task deleted',
                  summary ? `${deleting.title} · ${summary}` : undefined,
                )
                if (editing !== null && editing !== 'new' && editing.id === deleting.id)
                  setEditing(null)
                setDeleting(null)
              },
              onError: (err) => toast.error('Could not delete the task', (err as Error).message),
            })
          }
        />
      )}
    </div>
  )
}

function TemplateForm({
  group,
  groups,
  type,
  syncs,
  initial,
  nextOrder,
  people,
  onDone,
}: {
  group: { id: string; name: string; nature: string | null }
  groups: { id: string; name: string; nature: string | null }[]
  /** The type tab the form was opened from. */
  type: TaskNature
  /** The database puts master tasks into Tasks (sync update applied). */
  syncs: boolean
  initial: TaskTemplate | null
  nextOrder: number
  people: { id: string; full_name: string | null; email: string }[]
  onDone: () => void
}) {
  const toast = useToast()
  const save = useSaveTaskTemplate()
  const [nature, setNature] = useState<TaskNature>(initial?.nature ?? type)
  const [groupId, setGroupId] = useState(initial?.category_id ?? group.id)
  const chosenGroup = groups.find((g) => g.id === groupId) ?? group
  // A typed group fixes the task type; a group under both types lets you pick.
  const fixedType = (chosenGroup.nature as TaskNature | null) ?? null
  const effectiveType = fixedType ?? nature
  const groupOptions = groups
    .filter((g) => g.id === groupId || groupFitsType(g.nature, effectiveType))
    .sort((a, b) => a.name.localeCompare(b.name))
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [active, setActive] = useState(initial?.is_active ?? true)
  const [userIds, setUserIds] = useState<Set<string>>(new Set(initial?.userIds ?? []))
  const [search, setSearch] = useState('')
  const shown = people.filter((p) =>
    `${p.full_name ?? ''} ${p.email}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const toggle = (id: string) =>
    setUserIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <form
      data-testid="tm-task-form"
      className="border-brand-200 bg-brand-50/40 space-y-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        save.mutate(
          {
            id: initial?.id,
            category_id: groupId,
            title,
            description,
            nature: syncs ? effectiveType : undefined,
            is_active: active,
            sort_order: initial?.sort_order ?? nextOrder,
            userIds: [...userIds],
          },
          {
            onSuccess: ({ sync }) => {
              const summary = syncSummary(sync)
              const moved =
                groupId !== group.id || (syncs && effectiveType !== type)
                  ? ` · now under ${effectiveType === 'routine' ? 'Routine' : 'New'} tasks → ${chosenGroup.name}`
                  : ''
              toast.success(
                initial ? 'Task updated' : 'Task added',
                `${title.trim()} · ${chosenGroup.name}${moved}${summary ? ` · ${summary}` : ''}`,
              )
              onDone()
            },
            onError: (err) => toast.error('Could not save the task', (err as Error).message),
          },
        )
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="tm-task-title">Task *</Label>
          <Input
            id="tm-task-title"
            data-testid="tm-task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Lead generation calls"
            required
          />
        </div>
        <div>
          <Label htmlFor="tm-task-desc">Description</Label>
          <Textarea
            id="tm-task-desc"
            data-testid="tm-task-desc"
            rows={1}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional: steps, expected output…"
          />
        </div>
      </div>

      {syncs && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="tm-task-type">Task type</Label>
            {fixedType ? (
              <p
                id="tm-task-type"
                data-testid="tm-task-type-fixed"
                className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600"
              >
                {fixedType === 'routine' ? 'Routine task' : 'New task'} (set by the group)
              </p>
            ) : (
              <Select
                id="tm-task-type"
                data-testid="tm-task-type"
                value={nature}
                onChange={(e) => setNature(e.target.value as TaskNature)}
              >
                <option value="new">New task</option>
                <option value="routine">Routine task</option>
              </Select>
            )}
          </div>
          <div>
            <Label htmlFor="tm-task-group">Task group</Label>
            <Select
              id="tm-task-group"
              data-testid="tm-task-group"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            >
              {groupOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.nature ? '' : ' (both types)'}
                </option>
              ))}
            </Select>
          </div>
        </div>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <Label className="mb-0">{syncs ? 'Who gets this task' : 'Who sees this task'}</Label>
          <span className="text-[11px] text-slate-500" data-testid="tm-task-users-summary">
            {userIds.size === 0 ? 'Everyone (no one ticked)' : `${userIds.size} selected`}
            {userIds.size > 0 && (
              <button
                type="button"
                className="text-brand-700 ml-2 hover:underline"
                onClick={() => setUserIds(new Set())}
              >
                Clear
              </button>
            )}
          </span>
        </div>
        <Input
          data-testid="tm-task-users-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search people…"
          className="mb-1 h-8 text-xs"
        />
        <div className="max-h-36 overflow-y-auto rounded-md border border-slate-200 bg-white px-2 py-1">
          {shown.map((p) => (
            <label
              key={p.id}
              className="flex cursor-pointer items-center gap-2 py-0.5 text-sm text-slate-700"
            >
              <input
                type="checkbox"
                data-testid={`tm-task-user-${p.email}`}
                checked={userIds.has(p.id)}
                onChange={() => toggle(p.id)}
                className="text-brand-600 size-4 rounded border-slate-300"
              />
              <span className="truncate">{p.full_name || p.email}</span>
            </label>
          ))}
          {shown.length === 0 && <p className="py-1 text-xs text-slate-400">No one matches.</p>}
        </div>
        {syncs && (
          <p className="mt-1 text-[11px] text-slate-500" data-testid="tm-task-users-hint">
            {userIds.size === 0
              ? 'With no one ticked, the task is only offered in the New task form. Nobody gets it in Tasks.'
              : 'Each ticked person gets this task in their Tasks list, with their own status and progress. Unticking someone removes their task only if they have not started it.'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            data-testid="tm-task-active"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="text-brand-600 size-4 rounded border-slate-300"
          />
          {syncs
            ? 'Active (in Tasks and the New task form)'
            : 'Active (shown in the New task form)'}
        </label>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" size="sm" data-testid="tm-task-save" loading={save.isPending}>
            {initial ? 'Save' : 'Add task'}
          </Button>
        </div>
      </div>
    </form>
  )
}
