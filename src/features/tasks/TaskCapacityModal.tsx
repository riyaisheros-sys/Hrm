import { useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { useToast } from '@/components/ui/toast-context'
import { cn } from '@/lib/cn'
import { useUsers } from '@/features/admin/users/hooks'
import { useSetUserCapacity, useTaskPolicy, useUpdateTaskPolicy, type TaskRow } from './hooks'

/**
 * Task capacity: the most open tasks a person may hold before new planning is
 * blocked. Shows every active employee's open tasks against their limit, with
 * the default and per-person overrides editable in one place.
 */
export function TaskCapacityModal({ tasks, onClose }: { tasks: TaskRow[]; onClose: () => void }) {
  const { data: users = [] } = useUsers()
  const { data: policy } = useTaskPolicy()
  const updatePolicy = useUpdateTaskPolicy()
  const setCapacity = useSetUserCapacity()
  const toast = useToast()
  const [defaultDraft, setDefaultDraft] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')

  const fallback = policy?.default_task_capacity ?? 25
  const defaultValue = defaultDraft ?? String(fallback)

  const openByUser = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of tasks)
      if (t.assignee_id && !t.status?.is_terminal)
        m.set(t.assignee_id, (m.get(t.assignee_id) ?? 0) + 1)
    return m
  }, [tasks])

  const rows = users
    .filter((u) => u.status !== 'inactive')
    .filter((u) => {
      const q = query.trim().toLowerCase()
      return !q || `${u.full_name} ${u.email} ${u.employee_code ?? ''}`.toLowerCase().includes(q)
    })
    .map((u) => {
      const own = (u as { task_capacity?: number | null }).task_capacity ?? null
      const cap = own ?? fallback
      const open = openByUser.get(u.id) ?? 0
      return { u, own, cap, open }
    })
    .sort((a, b) => b.open / b.cap - a.open / a.cap)

  function saveUser(userId: string, raw: string) {
    const v = raw.trim()
    const capacity = v === '' ? null : Math.max(1, Math.round(Number(v)))
    if (capacity !== null && !Number.isFinite(capacity)) return
    setCapacity.mutate(
      { userId, capacity },
      {
        onSuccess: () => {
          setDrafts((d) => {
            const next = { ...d }
            delete next[userId]
            return next
          })
          toast.success(capacity === null ? 'Using the default capacity' : 'Capacity saved')
        },
        onError: (err) => toast.error('Save failed', (err as Error).message),
      },
    )
  }

  return (
    <Modal open onClose={onClose} title="Task capacity" testid="task-capacity-modal" size="wide">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Capacity is the most open tasks a person can hold. Above it they cannot plan new work
          until some tasks are completed or approved. Completed and rejected tasks do not count.
        </p>

        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div>
            <Label htmlFor="task-default-cap">Default capacity</Label>
            <Input
              id="task-default-cap"
              data-testid="task-default-capacity"
              type="number"
              min="1"
              value={defaultValue}
              onChange={(e) => setDefaultDraft(e.target.value)}
              className="mt-1 w-28"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            data-testid="save-default-capacity"
            loading={updatePolicy.isPending}
            onClick={() => {
              const n = Math.max(1, Math.round(Number(defaultValue)))
              updatePolicy.mutate(
                { default_task_capacity: n },
                {
                  onSuccess: () => {
                    setDefaultDraft(null)
                    toast.success('Default capacity saved')
                  },
                  onError: (err: unknown) => toast.error('Save failed', (err as Error).message),
                },
              )
            }}
          >
            Save
          </Button>
          <p className="basis-full text-xs text-slate-500">
            Used by everyone without their own capacity below.
          </p>
        </div>

        <Input
          placeholder="Search employee"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-xs"
        />

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm" data-testid="capacity-table">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-3 font-medium">Employee</th>
                <th className="py-2 pr-3 font-medium">Open tasks</th>
                <th className="py-2 pr-3 font-medium">Usage</th>
                <th className="py-2 pr-3 font-medium">Own capacity</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ u, own, cap, open }) => {
                const pct = Math.min(100, Math.round((open / cap) * 100))
                const over = open > cap
                const full = open === cap
                const draft = drafts[u.id]
                const value = draft ?? (own != null ? String(own) : '')
                return (
                  <tr key={u.id} className="border-b border-slate-100" data-testid="capacity-row">
                    <td className="py-2 pr-3">
                      <div className="font-medium text-slate-800">{u.full_name || u.email}</div>
                      <div className="text-xs text-slate-400">{u.employee_code || u.email}</div>
                    </td>
                    <td className="py-2 pr-3 font-semibold whitespace-nowrap text-slate-900">
                      {open} <span className="font-normal text-slate-400">/ {cap}</span>
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              over ? 'bg-red-500' : full ? 'bg-amber-500' : 'bg-emerald-500',
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            'text-xs font-medium',
                            over ? 'text-red-700' : full ? 'text-amber-700' : 'text-emerald-700',
                          )}
                        >
                          {over ? 'Over limit' : full ? 'At limit' : `${cap - open} free`}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        type="number"
                        min="1"
                        aria-label={`Capacity for ${u.full_name || u.email}`}
                        placeholder={`Default (${fallback})`}
                        value={value}
                        onChange={(e) => setDrafts((d) => ({ ...d, [u.id]: e.target.value }))}
                        className="w-32"
                      />
                    </td>
                    <td className="py-2 text-right">
                      {draft !== undefined && draft !== (own != null ? String(own) : '') && (
                        <Button size="sm" variant="outline" onClick={() => saveUser(u.id, draft)}>
                          Save
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">Leave “Own capacity” empty to use the default.</p>
      </div>
    </Modal>
  )
}
