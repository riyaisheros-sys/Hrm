import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookText, Download } from 'lucide-react'
import {
  POLICY_MODULES,
  needsAck,
  policyAppliesTo,
  useMyPolicies,
  usePolicyAcks,
  type Policy,
  type PolicyAudience,
  type PolicySettings,
} from './hooks'
import { useDepartments, useTeams } from '@/features/admin/hierarchy/hooks'
import { useDesignations } from '@/features/performance/hooks'
import { useUsers } from '@/features/admin/users/hooks'
import { useActivePeople } from '@/lib/people'
import { exportExcel } from '@/features/reports/export'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/cn'

export function defaultSettings(p?: Policy | null): PolicySettings {
  return {
    applies_all: p?.applies_all ?? true,
    applies_user_ids: p?.applies_user_ids ?? [],
    applies_department_ids: p?.applies_department_ids ?? [],
    applies_team_ids: p?.applies_team_ids ?? [],
    applies_designation_ids: p?.applies_designation_ids ?? [],
    effective_date: p?.effective_date ?? null,
    requires_ack: p?.requires_ack ?? true,
    module: p?.module ?? null,
  }
}

export const moduleLabel = (value: string | null | undefined) =>
  POLICY_MODULES.find((m) => m.value === value)?.label ?? value ?? ''

/** A short checkbox list with a search box. */
function PickList({
  label,
  options,
  value,
  onChange,
  testid,
}: {
  label: string
  options: { id: string; name: string; hint?: string }[]
  value: string[]
  onChange: (next: string[]) => void
  testid: string
}) {
  const [q, setQ] = useState('')
  const shown = options.filter((o) => !q || o.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600">
          {label} {value.length > 0 && <span className="text-brand-600">({value.length})</span>}
        </span>
        {value.length > 0 && (
          <button
            type="button"
            className="text-[11px] text-slate-400 hover:text-slate-700"
            onClick={() => onChange([])}
          >
            Clear
          </button>
        )}
      </div>
      {options.length > 6 && (
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search…"
          className="mb-1 h-7 text-xs"
        />
      )}
      <div
        className="max-h-32 overflow-y-auto rounded-md border border-slate-200 bg-white p-1"
        data-testid={testid}
      >
        {shown.length === 0 && <p className="px-2 py-1 text-xs text-slate-400">None</p>}
        {shown.map((o) => (
          <label
            key={o.id}
            className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-50"
          >
            <input
              type="checkbox"
              className="accent-brand-600"
              checked={value.includes(o.id)}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))
              }
            />
            <span className="flex-1 truncate">{o.name}</span>
            {o.hint && <span className="shrink-0 text-[10px] text-slate-400">{o.hint}</span>}
          </label>
        ))}
      </div>
    </div>
  )
}

/** Applicability, effective date, acknowledgement and module for a policy. */
export function PolicySettingsFields({
  value,
  onChange,
}: {
  value: PolicySettings
  onChange: (next: PolicySettings) => void
}) {
  const { data: departments = [] } = useDepartments()
  const { data: teams = [] } = useTeams()
  const { data: designations = [] } = useDesignations()
  const { data: people = [] } = useActivePeople()
  const deptName = new Map(departments.map((d) => [d.id, d.name]))
  const set = (patch: Partial<PolicySettings>) => onChange({ ...value, ...patch })

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 p-3" data-testid="policy-applicability">
        <p className="mb-2 text-sm font-medium text-slate-700">Applies to</p>
        <div className="mb-3 flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="policy-applies"
              data-testid="policy-applies-all"
              checked={value.applies_all}
              onChange={() => set({ applies_all: true })}
            />
            Everyone
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="policy-applies"
              data-testid="policy-applies-selected"
              checked={!value.applies_all}
              onChange={() => set({ applies_all: false })}
            />
            Selected departments, sub-departments, designations or employees
          </label>
        </div>
        {!value.applies_all && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <PickList
                label="Departments"
                testid="policy-pick-departments"
                options={departments.map((d) => ({ id: d.id, name: d.name }))}
                value={value.applies_department_ids}
                onChange={(v) => set({ applies_department_ids: v })}
              />
              <PickList
                label="Sub-departments"
                testid="policy-pick-teams"
                options={teams.map((t) => ({
                  id: t.id,
                  name: t.name,
                  hint: deptName.get(t.department_id ?? '') ?? '',
                }))}
                value={value.applies_team_ids}
                onChange={(v) => set({ applies_team_ids: v })}
              />
              <PickList
                label="Designations"
                testid="policy-pick-designations"
                options={designations
                  .filter((d) => d.is_active || value.applies_designation_ids.includes(d.id))
                  .map((d) => ({
                    id: d.id,
                    name: d.name,
                    hint: deptName.get(d.department_id) ?? '',
                  }))}
                value={value.applies_designation_ids}
                onChange={(v) => set({ applies_designation_ids: v })}
              />
              <PickList
                label="Employees"
                testid="policy-pick-employees"
                options={people.map((p) => ({ id: p.id, name: p.full_name || p.email }))}
                value={value.applies_user_ids}
                onChange={(v) => set({ applies_user_ids: v })}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              An employee is included if they match any one of the ticked items.
            </p>
          </>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="policy-effective">Effective date</Label>
          <Input
            id="policy-effective"
            data-testid="policy-effective-date"
            type="date"
            value={value.effective_date ?? ''}
            onChange={(e) => set({ effective_date: e.target.value || null })}
          />
        </div>
        <div>
          <Label htmlFor="policy-module">Linked HRMS module</Label>
          <Select
            id="policy-module"
            data-testid="policy-module"
            value={value.module ?? ''}
            onChange={(e) => set({ module: e.target.value || null })}
          >
            <option value="">— None —</option>
            {POLICY_MODULES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="policy-ack">Acknowledgement</Label>
          <Select
            id="policy-ack"
            data-testid="policy-requires-ack"
            value={value.requires_ack ? 'required' : 'optional'}
            onChange={(e) => set({ requires_ack: e.target.value === 'required' })}
          >
            <option value="required">Required</option>
            <option value="optional">Optional</option>
          </Select>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Employees it applies to are notified when a version is published. The linked module shows
        this policy on its page.
      </p>
    </div>
  )
}

/** One-line summary of who a policy applies to. */
export function audienceSummary(
  p: Policy,
  names: {
    departments: Map<string, string>
    teams: Map<string, string>
    designations: Map<string, string>
  },
) {
  if (p.applies_all !== false) return 'Everyone'
  const parts = [
    ...(p.applies_department_ids ?? []).map((id) => names.departments.get(id) ?? 'Department'),
    ...(p.applies_team_ids ?? []).map((id) => names.teams.get(id) ?? 'Sub-department'),
    ...(p.applies_designation_ids ?? []).map((id) => names.designations.get(id) ?? 'Designation'),
  ]
  const people = (p.applies_user_ids ?? []).length
  if (people) parts.push(`${people} employee${people === 1 ? '' : 's'}`)
  return parts.length ? parts.join(', ') : 'Nobody selected yet'
}

/** Employee-wise acknowledgement status of the current version, with date and time. */
export function AckStatusSection({
  policy,
  versionId,
}: {
  policy: Policy
  versionId: string | null
}) {
  const { data: users = [] } = useUsers()
  const { data: departments = [] } = useDepartments()
  const { data: acks } = usePolicyAcks(versionId)
  const [view, setView] = useState<'all' | 'done' | 'pending'>('all')
  const deptName = new Map(departments.map((d) => [d.id, d.name]))
  const audience = useMemo(
    () =>
      users
        .filter((u) => u.status === 'active')
        .filter((u) => policyAppliesTo(policy, u as unknown as PolicyAudience)),
    [users, policy],
  )
  const rows = audience.map((u) => ({
    id: u.id,
    name: u.full_name || u.email,
    code: u.employee_code ?? '',
    department: deptName.get(u.department_id ?? '') ?? '—',
    at: acks?.get(u.id) ?? null,
  }))
  const done = rows.filter((r) => r.at).length
  const shown = rows.filter((r) => (view === 'all' ? true : view === 'done' ? !!r.at : !r.at))
  const required = needsAck(policy)

  if (!versionId)
    return (
      <p className="mb-4 text-sm text-slate-500">
        Publish the first version to start collecting acknowledgements.
      </p>
    )

  return (
    <div className="mb-4 rounded-lg border border-slate-100 p-3" data-testid="policy-ack-status">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
          Acknowledgement status · current version
        </h3>
        <div className="flex items-center gap-2">
          <Badge tone={done === rows.length && rows.length > 0 ? 'green' : 'amber'}>
            {done} of {rows.length} acknowledged
          </Badge>
          {!required && <Badge tone="slate">Optional</Badge>}
          <Button
            size="sm"
            variant="outline"
            data-testid="policy-ack-export"
            onClick={() =>
              exportExcel(
                `policy-acknowledgements-${policy.title.replace(/[^a-z0-9]+/gi, '-')}`,
                [
                  { key: 'name', label: 'Employee' },
                  { key: 'code', label: 'Code' },
                  { key: 'department', label: 'Department' },
                  { key: 'status', label: 'Status' },
                  { key: 'at', label: 'Acknowledged at' },
                ],
                rows.map((r) => ({
                  name: r.name,
                  code: r.code,
                  department: r.department,
                  status: r.at ? 'Acknowledged' : required ? 'Pending' : 'Not acknowledged',
                  at: r.at ? formatDateTime(r.at) : '',
                })),
              )
            }
          >
            <Download className="size-4" /> Excel
          </Button>
        </div>
      </div>
      <div className="mb-2 flex gap-1.5">
        {(
          [
            ['all', `All (${rows.length})`],
            ['done', `Acknowledged (${done})`],
            ['pending', `Pending (${rows.length - done})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-testid={`policy-ack-view-${key}`}
            onClick={() => setView(key)}
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs',
              view === key
                ? 'bg-brand-600 font-semibold text-white'
                : 'border border-slate-200 text-slate-600 hover:border-slate-300',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="max-h-72 overflow-y-auto">
        <Table data-testid="policy-ack-table">
          <Thead>
            <tr>
              <Th>Employee</Th>
              <Th>Department</Th>
              <Th>Status</Th>
              <Th>Date &amp; time</Th>
            </tr>
          </Thead>
          <Tbody>
            {shown.length === 0 && (
              <tr>
                <Td colSpan={4} className="text-center text-xs text-slate-400">
                  Nobody here.
                </Td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} data-testid="policy-ack-row">
                <Td className="font-medium text-slate-800">
                  {r.name}
                  {r.code && <span className="ml-1 text-xs text-slate-400">{r.code}</span>}
                </Td>
                <Td className="text-xs text-slate-500">{r.department}</Td>
                <Td>
                  {r.at ? (
                    <Badge tone="green">Acknowledged</Badge>
                  ) : (
                    <Badge tone={required ? 'amber' : 'slate'}>
                      {required ? 'Pending' : 'Not acknowledged'}
                    </Badge>
                  )}
                </Td>
                <Td className="text-xs whitespace-nowrap text-slate-600">
                  {r.at ? formatDateTime(r.at) : '—'}
                </Td>
              </tr>
            ))}
          </Tbody>
        </Table>
      </div>
    </div>
  )
}

/**
 * "Policy" link on a module's page: the active policies linked to that
 * module which apply to the signed-in employee.
 */
export function ModulePolicyLink({ module }: { module: string }) {
  const { data: policies = [] } = useMyPolicies()
  const linked = policies.filter((p) => p.module === module)
  if (linked.length === 0) return null
  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-1.5"
      data-testid={`module-policy-${module}`}
    >
      <span className="text-xs text-slate-500">Policy:</span>
      {linked.map((p) => (
        <Link
          key={p.id}
          to={`/policies?policy=${p.id}`}
          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
          title="Open the policy"
        >
          <BookText className="size-3.5" /> {p.title}
          {p.effective_date && (
            <span className="font-normal text-indigo-500">
              · from {formatDate(p.effective_date)}
            </span>
          )}
        </Link>
      ))}
    </div>
  )
}
