import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  useAssignMembers,
  useCompanies,
  useCreateDepartment,
  useCreateTeam,
  useDeleteDepartment,
  useDeleteTeam,
  useUpdateDepartment,
  useUpdateTeam,
  useDepartments,
  useSaveCompany,
  useTeams,
  useUpdateTeamManager,
} from './hooks'
import { useUsers, type UserRow } from '@/features/admin/users/hooks'
import { managerOptions, useManagerCandidateIds } from '@/lib/managers'
import {
  useDeleteDesignation,
  useDesignations,
  useSaveDesignation,
  type Designation,
} from '@/features/performance/hooks'
import { useProfile } from '@/features/rbac/profile-context'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { EmptyState } from '@/components/ui/EmptyState'
import { Card, CardBody } from '@/components/ui/Card'
import { ColumnChips } from '@/components/ui/ColumnChips'
import { useColumnConfig } from '@/lib/useColumnConfig'
import { StickyHeader } from '@/components/ui/StickyHeader'
import { SortFilterTh } from '@/components/ui/SortFilterTh'
import { useTableControls } from '@/lib/useTableControls'
import { cn } from '@/lib/cn'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

type DeptEdit = { id: string; name: string; company_id: string }
type TeamEdit = { id: string; name: string; department_id: string }
type PendingDelete = { kind: 'department' | 'team'; id: string; name: string }
type MembersTarget = {
  deptId: string
  deptName: string
  teamId: string | null
  teamName: string | null
}

export function HierarchyPage() {
  const { hasPermission } = useProfile()
  const canManage = hasPermission('hierarchy.manage')
  // Moving people between departments edits their profile (users.manage).
  const canMembers = hasPermission('users.manage')
  const canDesignations =
    hasPermission('hierarchy.manage') ||
    hasPermission('users.manage') ||
    hasPermission('appraisal.manage')
  const toast = useToast()
  const { data: designations = [] } = useDesignations()
  const [designationModal, setDesignationModal] = useState<{
    editing: Designation | null
    departmentId: string
  } | null>(null)
  const designationsByDept = useMemo(() => {
    const map = new Map<string, Designation[]>()
    for (const d of designations) map.set(d.department_id, [...(map.get(d.department_id) ?? []), d])
    return map
  }, [designations])

  const { data: companies = [] } = useCompanies()
  const { data: departments = [] } = useDepartments()
  const { data: teams = [] } = useTeams()
  const { data: users = [] } = useUsers()
  // Inactive employees are not counted or listed as members.
  const activeUsers = useMemo(() => users.filter((u) => u.status !== 'inactive'), [users])
  const managerIds = useManagerCandidateIds(users)
  const updateManager = useUpdateTeamManager()
  const delDept = useDeleteDepartment()
  const delTeam = useDeleteTeam()
  const saveCompany = useSaveCompany()

  const [deptModal, setDeptModal] = useState(false)
  const [teamModal, setTeamModal] = useState(false)
  const [editDept, setEditDept] = useState<DeptEdit | null>(null)
  const [editTeam, setEditTeam] = useState<TeamEdit | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [membersFor, setMembersFor] = useState<MembersTarget | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [editingCompanyId, setEditingCompanyId] = useState<string | undefined>()
  const [deptFilter, setDeptFilter] = useState('')
  const [managerFilter, setManagerFilter] = useState('')
  const [search, setSearch] = useState('')

  const nameById = useMemo(() => new Map(users.map((u) => [u.id, u.full_name || u.email])), [users])
  const emailById = useMemo(() => new Map(users.map((u) => [u.id, u.email])), [users])
  const membersByTeam = useMemo(() => {
    const map = new Map<string, typeof users>()
    for (const u of activeUsers) {
      if (!u.team_id) continue
      const arr = map.get(u.team_id) ?? []
      arr.push(u)
      map.set(u.team_id, arr)
    }
    return map
  }, [activeUsers])
  const membersByDept = useMemo(() => {
    const map = new Map<string, typeof users>()
    for (const u of activeUsers) {
      if (!u.department_id) continue
      const arr = map.get(u.department_id) ?? []
      arr.push(u)
      map.set(u.department_id, arr)
    }
    return map
  }, [activeUsers])
  // Manager filter: only people who manage a sub-department.
  const rowManagers = useMemo(() => {
    const ids = new Set(teams.map((t) => t.reporting_manager_id).filter((id): id is string => !!id))
    return users
      .filter((u) => ids.has(u.id))
      .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email))
  }, [teams, users])

  // All data denormalized to one row per (department, team) pair. A dept with
  // no team still emits one row so admins can see empty departments.
  type Row = {
    deptId: string
    deptName: string
    company: string
    teamId: string | null
    teamName: string | null
    managerId: string | null
    members: typeof users
    deptMembers: typeof users
  }
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    for (const d of departments) {
      const deptMembers = membersByDept.get(d.id) ?? []
      const deptTeams = teams.filter((t) => t.department_id === d.id)
      if (deptTeams.length === 0) {
        out.push({
          deptId: d.id,
          deptName: d.name,
          company: d.company?.name ?? '—',
          teamId: null,
          teamName: null,
          managerId: null,
          members: [],
          deptMembers,
        })
        continue
      }
      for (const t of deptTeams) {
        out.push({
          deptId: d.id,
          deptName: d.name,
          company: d.company?.name ?? '—',
          teamId: t.id,
          teamName: t.name,
          managerId: t.reporting_manager_id ?? null,
          members: membersByTeam.get(t.id) ?? [],
          deptMembers,
        })
      }
    }
    return out
  }, [departments, teams, membersByDept, membersByTeam])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (deptFilter && r.deptId !== deptFilter) return false
      if (managerFilter && r.managerId !== managerFilter) return false
      if (q) {
        const hay = [
          r.deptName,
          r.teamName ?? '',
          r.company,
          r.managerId ? (nameById.get(r.managerId) ?? '') : '',
          ...r.members.map((m) => m.full_name || m.email),
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, deptFilter, managerFilter, search, nameById])

  const COLUMNS = useMemo(
    () => [
      { id: 'sno', label: 'S.No' },
      { id: 'department', label: 'Department' },
      { id: 'team', label: 'Sub-Department' },
      { id: 'designations', label: 'Designations' },
      { id: 'members', label: 'Members' },
      { id: 'manager', label: 'Manager' },
      { id: 'company', label: 'Company' },
      { id: 'actions', label: 'Actions' },
    ],
    [],
  )
  const colConfig = useColumnConfig('hierarchy', COLUMNS)
  const visibleIds = new Set(colConfig.visible.map((c) => c.id))
  const hasFilters = !!(deptFilter || managerFilter || search)
  const controls = useTableControls(filteredRows, {
    department: (r) => r.deptName,
    team: (r) => r.teamName,
    members: (r) => r.members.map((m) => m.full_name || m.email).join(', '),
    manager: (r) => (r.managerId ? nameById.get(r.managerId) : ''),
    company: (r) => r.company,
  })
  const tableRows = controls.rows

  return (
    <div data-testid="hierarchy-page">
      <PageHeader
        title="Departments, Sub-Departments & Designations"
        description="Structure your organisation in one place: departments, their sub-departments (with reporting managers) and designations."
      />

      {canManage && (
        <Card className="mb-6">
          <CardBody>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                Companies
              </h2>
              <span className="text-xs text-slate-400">Create or rename a company</span>
            </div>
            <form
              className="mb-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                saveCompany.mutate(
                  { id: editingCompanyId, name: companyName },
                  {
                    onSuccess: () => {
                      toast.success(editingCompanyId ? 'Company updated' : 'Company created')
                      setCompanyName('')
                      setEditingCompanyId(undefined)
                    },
                    onError: (error) => toast.error('Save failed', (error as Error).message),
                  },
                )
              }}
            >
              <Input
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                placeholder="Company name"
                required
              />
              <Button type="submit" loading={saveCompany.isPending}>
                {editingCompanyId ? 'Save name' : 'New company'}
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {companies.map((company) => (
                <button
                  key={company.id}
                  className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700"
                  onClick={() => {
                    setEditingCompanyId(company.id)
                    setCompanyName(company.name)
                  }}
                >
                  {company.name} <Pencil className="size-3" />
                </button>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Only the table toolbar stays pinned — the companies card scrolls away
          so the table keeps most of the screen. */}
      <StickyHeader testid="hierarchy-sticky-header" className="pt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Departments, Sub-Departments &amp; Designations
          </h2>
          {canManage && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                data-testid="new-department-button"
                onClick={() => setDeptModal(true)}
              >
                <Plus className="size-4" /> Department
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="whitespace-nowrap"
                data-testid="new-team-button"
                onClick={() => setTeamModal(true)}
              >
                <Plus className="size-4" /> Sub-Department
              </Button>
              {canDesignations && (
                <Button
                  size="sm"
                  data-testid="new-designation-button"
                  onClick={() =>
                    setDesignationModal({
                      editing: null,
                      departmentId: deptFilter || departments[0]?.id || '',
                    })
                  }
                >
                  <Plus className="size-4" /> Designation
                </Button>
              )}
            </div>
          )}
        </div>

        <ColumnChips
          config={colConfig}
          title="Display headings"
          testid="hierarchy-chips"
          className="mb-3"
        />

        <div className="mb-3 flex flex-wrap items-end gap-3" data-testid="hierarchy-filters">
          <div>
            <Label htmlFor="hier-dept-filter" className="text-xs text-slate-500">
              Department
            </Label>
            <Select
              id="hier-dept-filter"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-48"
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="hier-mgr-filter" className="text-xs text-slate-500">
              Manager
            </Label>
            <Select
              id="hier-mgr-filter"
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="w-48"
            >
              <option value="">All managers</option>
              {rowManagers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name || u.email}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="hier-search" className="text-xs text-slate-500">
              Search
            </Label>
            <Input
              id="hier-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, member, email…"
              className="w-56"
            />
          </div>
          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              data-testid="clear-hierarchy-filters"
              onClick={() => {
                setDeptFilter('')
                setManagerFilter('')
                setSearch('')
              }}
            >
              <X className="size-4" /> Clear
            </Button>
          )}
        </div>
      </StickyHeader>

      <div className="pt-4">
        {filteredRows.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No matches' : 'No departments or sub-departments yet'}
            testid="hierarchy-empty"
          />
        ) : (
          <Table data-testid="hierarchy-table">
            <Thead>
              <tr>
                {colConfig.visible.map((c) => {
                  const color = colConfig.headingColorOf(c.id)
                  return c.id === 'sno' || c.id === 'actions' ? (
                    <Th
                      key={c.id}
                      className={cn(
                        c.id === 'sno' && 'w-10',
                        c.id === 'actions' && 'w-20 text-right',
                      )}
                      style={color ? { color } : undefined}
                    >
                      {c.label}
                    </Th>
                  ) : (
                    <SortFilterTh
                      key={c.id}
                      controls={controls}
                      k={c.id}
                      style={color ? { color } : undefined}
                    >
                      {c.label}
                    </SortFilterTh>
                  )
                })}
              </tr>
            </Thead>
            <Tbody>
              {tableRows.map((r, i) => {
                const firstOfDept = i === 0 || tableRows[i - 1].deptId !== r.deptId
                const managerName = r.managerId ? (nameById.get(r.managerId) ?? '—') : '—'
                const managerEmail = r.managerId ? (emailById.get(r.managerId) ?? '') : ''
                return (
                  <tr
                    key={`${r.deptId}-${r.teamId ?? 'none'}`}
                    data-testid="hierarchy-row"
                    data-dept={r.deptName}
                    data-team={r.teamName ?? ''}
                  >
                    {visibleIds.has('sno') && (
                      <Td className="text-xs text-slate-400 tabular-nums">{i + 1}</Td>
                    )}
                    {visibleIds.has('department') && (
                      <Td className={firstOfDept ? 'font-medium text-slate-900' : 'text-slate-300'}>
                        {firstOfDept ? (
                          <>
                            {r.deptName}
                            <div className="text-xs font-normal text-slate-400">
                              {r.deptMembers.length}{' '}
                              {r.deptMembers.length === 1 ? 'person' : 'people'} in dept
                            </div>
                          </>
                        ) : (
                          '↳'
                        )}
                      </Td>
                    )}
                    {visibleIds.has('team') && (
                      <Td className="font-medium text-slate-800">
                        {r.teamName ?? (
                          <span className="text-xs text-slate-400 italic">No sub-departments</span>
                        )}
                      </Td>
                    )}
                    {visibleIds.has('designations') && (
                      <Td>
                        {firstOfDept && (
                          <div
                            className="flex max-w-64 flex-wrap gap-1"
                            data-testid="dept-designations"
                          >
                            {(designationsByDept.get(r.deptId) ?? []).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                data-testid="designation-chip"
                                disabled={!canDesignations}
                                title={canDesignations ? `Edit ${d.name}` : d.name}
                                onClick={() =>
                                  setDesignationModal({ editing: d, departmentId: d.department_id })
                                }
                                className={
                                  d.is_active
                                    ? 'rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 enabled:hover:bg-indigo-100'
                                    : 'rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-400 line-through'
                                }
                              >
                                {d.name}
                              </button>
                            ))}
                            {canDesignations && (
                              <button
                                type="button"
                                data-testid="add-dept-designation"
                                aria-label={`Add a designation to ${r.deptName}`}
                                title={`Add a designation to ${r.deptName}`}
                                onClick={() =>
                                  setDesignationModal({ editing: null, departmentId: r.deptId })
                                }
                                className="hover:border-brand-300 hover:text-brand-600 rounded-full border border-dashed border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-400"
                              >
                                <Plus className="inline size-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </Td>
                    )}
                    {visibleIds.has('members') && (
                      <Td>
                        {(() => {
                          // A department without sub-departments lists its own people.
                          const shown = r.teamId ? r.members : firstOfDept ? r.deptMembers : []
                          const addButton = canMembers && (r.teamId || firstOfDept) && (
                            <button
                              type="button"
                              data-testid="add-members"
                              aria-label={`Add members to ${r.teamName ?? r.deptName}`}
                              title={`Add members to ${r.teamName ?? r.deptName}`}
                              onClick={() =>
                                setMembersFor({
                                  deptId: r.deptId,
                                  deptName: r.deptName,
                                  teamId: r.teamId,
                                  teamName: r.teamName,
                                })
                              }
                              className="hover:border-brand-300 hover:text-brand-600 rounded-full border border-dashed border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-400"
                            >
                              <Plus className="inline size-3" />
                            </button>
                          )
                          return shown.length === 0 ? (
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-slate-400">—</span>
                              {addButton}
                            </div>
                          ) : (
                            <div
                              className="flex max-w-56 flex-wrap items-center gap-1"
                              data-testid="row-members"
                            >
                              {shown.slice(0, 3).map((m) => (
                                <span
                                  key={m.id}
                                  title={m.email}
                                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                                >
                                  {m.full_name || m.email}
                                </span>
                              ))}
                              {shown.length > 3 && (
                                <span
                                  className="text-[11px] text-slate-500"
                                  title={shown
                                    .slice(3)
                                    .map((m) => m.full_name || m.email)
                                    .join(', ')}
                                >
                                  +{shown.length - 3} more
                                </span>
                              )}
                              {addButton}
                            </div>
                          )
                        })()}
                      </Td>
                    )}
                    {visibleIds.has('manager') && (
                      <Td>
                        {r.teamId ? (
                          canManage ? (
                            <>
                              <Select
                                aria-label={`Manager for ${r.teamName}`}
                                value={r.managerId ?? ''}
                                onChange={(e) =>
                                  updateManager.mutate({
                                    teamId: r.teamId!,
                                    managerId: e.target.value || null,
                                  })
                                }
                                className="h-8 text-xs"
                              >
                                <option value="">— None —</option>
                                {managerOptions(activeUsers, managerIds, [r.managerId]).map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.full_name || u.email}
                                  </option>
                                ))}
                                {r.managerId && !activeUsers.some((u) => u.id === r.managerId) && (
                                  <option value={r.managerId}>{managerName} (inactive)</option>
                                )}
                              </Select>
                              {r.managerId && (
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {managerEmail}
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div>{managerName}</div>
                              {managerEmail && (
                                <div className="text-[11px] text-slate-400">{managerEmail}</div>
                              )}
                            </>
                          )
                        ) : (
                          '—'
                        )}
                      </Td>
                    )}
                    {visibleIds.has('company') && (
                      <Td className="text-slate-500">{firstOfDept ? r.company : ''}</Td>
                    )}
                    {visibleIds.has('actions') && (
                      <Td>
                        <div className="flex justify-end gap-1">
                          {canManage && r.teamId && (
                            <>
                              <button
                                aria-label={`Edit sub-department ${r.teamName}`}
                                title={`Edit sub-department ${r.teamName}`}
                                data-testid="edit-team-button"
                                className="hover:text-brand-600 text-slate-400"
                                onClick={() => {
                                  const t = teams.find((x) => x.id === r.teamId)
                                  if (t)
                                    setEditTeam({
                                      id: t.id,
                                      name: t.name,
                                      department_id: t.department_id,
                                    })
                                }}
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                aria-label={`Delete sub-department ${r.teamName}`}
                                title={`Delete sub-department ${r.teamName}`}
                                className="text-slate-400 hover:text-red-600"
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'team',
                                    id: r.teamId!,
                                    name: r.teamName ?? '',
                                  })
                                }
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </>
                          )}
                          {canManage && firstOfDept && (
                            <>
                              <button
                                aria-label={`Edit department ${r.deptName}`}
                                title={`Edit department ${r.deptName}`}
                                data-testid="edit-department-button"
                                className="hover:text-brand-600 text-slate-300"
                                onClick={() => {
                                  const d = departments.find((x) => x.id === r.deptId)
                                  if (d)
                                    setEditDept({
                                      id: d.id,
                                      name: d.name,
                                      company_id: d.company_id,
                                    })
                                }}
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                aria-label={`Delete department ${r.deptName}`}
                                title={`Delete department ${r.deptName}`}
                                className="text-slate-300 hover:text-red-600"
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'department',
                                    id: r.deptId,
                                    name: r.deptName,
                                  })
                                }
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </Td>
                    )}
                  </tr>
                )
              })}
            </Tbody>
          </Table>
        )}
      </div>

      {(deptModal || editDept) && (
        <DepartmentModal
          key={editDept?.id ?? 'new'}
          editing={editDept}
          onClose={() => {
            setDeptModal(false)
            setEditDept(null)
          }}
          companies={companies}
        />
      )}
      {designationModal && (
        <DesignationModal
          key={designationModal.editing?.id ?? 'new'}
          editing={designationModal.editing}
          departmentId={designationModal.departmentId}
          departments={departments}
          onClose={() => setDesignationModal(null)}
        />
      )}
      {(teamModal || editTeam) && (
        <TeamModal
          key={editTeam?.id ?? 'new'}
          editing={editTeam}
          onClose={() => {
            setTeamModal(false)
            setEditTeam(null)
          }}
          departments={departments}
        />
      )}
      {membersFor && (
        <AddMembersModal
          target={membersFor}
          users={activeUsers}
          departments={departments}
          teams={teams}
          onClose={() => setMembersFor(null)}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title={`Delete ${pendingDelete.kind}?`}
          message={
            pendingDelete.kind === 'department'
              ? `Delete the department “${pendingDelete.name}”? Its sub-departments and designations are deleted too. Employees in it keep their records but lose this department, team and designation.`
              : `Delete the sub-department “${pendingDelete.name}”? Employees in it keep their records but lose this team.`
          }
          confirmLabel="Delete"
          loading={delDept.isPending || delTeam.isPending}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            const del = pendingDelete.kind === 'department' ? delDept : delTeam
            del.mutate(pendingDelete.id, {
              onSuccess: () => {
                toast.success(
                  pendingDelete.kind === 'department'
                    ? 'Department deleted'
                    : 'Sub-department deleted',
                )
                setPendingDelete(null)
              },
              onError: (e) => toast.error('Delete failed', (e as Error).message),
            })
          }}
        />
      )}
    </div>
  )
}

function DepartmentModal({
  editing,
  onClose,
  companies,
}: {
  editing: DeptEdit | null
  onClose: () => void
  companies: { id: string; name: string }[]
}) {
  const create = useCreateDepartment()
  const update = useUpdateDepartment()
  const toast = useToast()
  const [name, setName] = useState(editing?.name ?? '')
  const [companyId, setCompanyId] = useState(editing?.company_id ?? '')

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Edit department' : 'New department'}
      testid="department-modal"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const input = { name: name.trim(), company_id: companyId || companies[0]?.id }
          const done = {
            onSuccess: () => {
              toast.success(editing ? 'Department saved' : 'Department created')
              onClose()
            },
            onError: (err: unknown) =>
              toast.error(editing ? 'Could not save' : 'Could not create', (err as Error).message),
          }
          if (editing) update.mutate({ id: editing.id, ...input }, done)
          else create.mutate(input, done)
        }}
      >
        <div>
          <Label htmlFor="dept-company">Company</Label>
          <Select
            id="dept-company"
            data-testid="department-company-select"
            value={companyId || companies[0]?.id || ''}
            onChange={(e) => setCompanyId(e.target.value)}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="dept-name">Name</Label>
          <Input
            id="dept-name"
            data-testid="department-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="create-department-submit"
            loading={create.isPending || update.isPending}
          >
            {editing ? 'Save' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function TeamModal({
  editing,
  onClose,
  departments,
}: {
  editing: TeamEdit | null
  onClose: () => void
  departments: { id: string; name: string }[]
}) {
  const create = useCreateTeam()
  const update = useUpdateTeam()
  const toast = useToast()
  const [name, setName] = useState(editing?.name ?? '')
  const [deptId, setDeptId] = useState(editing?.department_id ?? '')

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Edit sub-department' : 'New sub-department'}
      testid="team-modal"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const input = { name: name.trim(), department_id: deptId || departments[0]?.id }
          const done = {
            onSuccess: () => {
              toast.success(editing ? 'Sub-department saved' : 'Sub-department created')
              onClose()
            },
            onError: (err: unknown) =>
              toast.error(editing ? 'Could not save' : 'Could not create', (err as Error).message),
          }
          if (editing) update.mutate({ id: editing.id, ...input }, done)
          else create.mutate(input, done)
        }}
      >
        <div>
          <Label htmlFor="team-dept">Department</Label>
          <Select
            id="team-dept"
            data-testid="team-department-select"
            value={deptId || departments[0]?.id || ''}
            onChange={(e) => setDeptId(e.target.value)}
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="team-name">Name</Label>
          <Input
            id="team-name"
            data-testid="team-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            data-testid="create-team-submit"
            loading={create.isPending || update.isPending}
          >
            {editing ? 'Save' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** Add, rename, move, turn off or delete a designation of a department. */
function DesignationModal({
  editing,
  departmentId,
  departments,
  onClose,
}: {
  editing: Designation | null
  departmentId: string
  departments: { id: string; name: string }[]
  onClose: () => void
}) {
  const save = useSaveDesignation()
  const del = useDeleteDesignation()
  const toast = useToast()
  const [name, setName] = useState(editing?.name ?? '')
  const [dept, setDept] = useState(editing?.department_id ?? departmentId)
  const [active, setActive] = useState(editing?.is_active ?? true)
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Edit designation' : 'New designation'}
      testid="designation-modal"
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(
            { id: editing?.id, department_id: dept, name, is_active: active },
            {
              onSuccess: () => {
                toast.success(editing ? 'Designation saved' : 'Designation added')
                onClose()
              },
              onError: (err) => {
                const msg = (err as Error).message
                toast.error(
                  'Could not save',
                  /duplicate|unique/i.test(msg)
                    ? 'This department already has that designation.'
                    : msg,
                )
              },
            },
          )
        }}
      >
        <div>
          <Label htmlFor="designation-dept">Department</Label>
          <Select
            id="designation-dept"
            data-testid="designation-department"
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            required
          >
            <option value="">— Select —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="designation-name">Designation</Label>
          <Input
            id="designation-name"
            data-testid="designation-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sales Executive"
            required
            autoFocus
          />
        </div>
        {editing && (
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            Active. A turned-off designation stays on existing employees but is not offered for new
            ones.
          </label>
        )}
        <p className="text-xs text-slate-500">
          Default KRA / KPI for each designation are set in Masters → Designations &amp; default KRA
          / KPI.
        </p>
        <div className="flex items-center justify-between gap-2">
          {editing ? (
            confirmDelete ? (
              <span className="flex items-center gap-2 text-xs text-red-600">
                Delete “{editing.name}”?
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  data-testid="designation-delete-confirm"
                  loading={del.isPending}
                  onClick={() =>
                    del.mutate(editing.id, {
                      onSuccess: () => {
                        toast.success('Designation deleted')
                        onClose()
                      },
                      onError: (err) =>
                        toast.error(
                          'Could not delete',
                          /foreign key|violates/i.test((err as Error).message)
                            ? 'Records still use this designation. Turn it off instead.'
                            : (err as Error).message,
                        ),
                    })
                  }
                >
                  Delete
                </Button>
              </span>
            ) : (
              <button
                type="button"
                data-testid="designation-delete"
                className="text-xs text-red-600 hover:underline"
                onClick={() => setConfirmDelete(true)}
              >
                Delete designation
              </button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" data-testid="designation-save" loading={save.isPending}>
              {editing ? 'Save' : 'Add designation'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Add employees to a sub-department (or to a department that has none). People
 * already in another department are moved; their current place is shown.
 */
function AddMembersModal({
  target,
  users,
  departments,
  teams,
  onClose,
}: {
  target: MembersTarget
  users: UserRow[]
  departments: { id: string; name: string }[]
  teams: { id: string; name: string }[]
  onClose: () => void
}) {
  const assign = useAssignMembers()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const deptName = new Map(departments.map((d) => [d.id, d.name]))
  const teamName = new Map(teams.map((t) => [t.id, t.name]))
  const placeOf = (u: UserRow) =>
    [u.department_id && deptName.get(u.department_id), u.team_id && teamName.get(u.team_id)]
      .filter(Boolean)
      .join(' · ')
  const already = (u: UserRow) =>
    target.teamId ? u.team_id === target.teamId : u.department_id === target.deptId
  const q = search.trim().toLowerCase()
  const candidates = users
    .filter((u) => !already(u))
    .filter(
      (u) =>
        !q || `${u.full_name ?? ''} ${u.email} ${u.employee_code ?? ''}`.toLowerCase().includes(q),
    )
    // People with no department first, then by name.
    .sort(
      (a, b) =>
        Number(!!a.department_id) - Number(!!b.department_id) ||
        (a.full_name || a.email).localeCompare(b.full_name || b.email),
    )
  const movingCount = users.filter(
    (u) => picked.has(u.id) && u.department_id && u.department_id !== target.deptId,
  ).length
  const where = target.teamName ? `${target.deptName} · ${target.teamName}` : target.deptName

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add members to ${target.teamName ?? target.deptName}`}
      testid="add-members-modal"
    >
      <div className="space-y-3">
        <Input
          type="search"
          aria-label="Search employees"
          data-testid="add-members-search"
          placeholder="Search name, email or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div
          className="max-h-72 overflow-y-auto rounded-lg border border-slate-200"
          data-testid="add-members-list"
        >
          {candidates.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-400">
              {q ? 'No matching employees.' : `Every active employee is already in ${where}.`}
            </p>
          ) : (
            candidates.map((u) => (
              <label
                key={u.id}
                className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-b-0 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  className="accent-brand-600"
                  data-testid={`add-member-opt-${u.email}`}
                  checked={picked.has(u.id)}
                  onChange={() =>
                    setPicked((prev) => {
                      const next = new Set(prev)
                      if (next.has(u.id)) next.delete(u.id)
                      else next.add(u.id)
                      return next
                    })
                  }
                />
                <span className="flex-1 text-slate-800">
                  {u.full_name || u.email}
                  {u.employee_code && (
                    <span className="ml-1 text-xs text-slate-400">{u.employee_code}</span>
                  )}
                </span>
                <span className="text-xs text-slate-400">{placeOf(u) || 'No department'}</span>
              </label>
            ))
          )}
        </div>
        {movingCount > 0 && (
          <p className="text-xs text-amber-700" data-testid="add-members-moving">
            {movingCount === 1 ? '1 person moves' : `${movingCount} people move`} here from another
            department. Check their designation on the Users page afterwards.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="add-members-save"
            disabled={picked.size === 0}
            loading={assign.isPending}
            onClick={() =>
              assign.mutate(
                { userIds: [...picked], departmentId: target.deptId, teamId: target.teamId },
                {
                  onSuccess: () => {
                    toast.success(
                      picked.size === 1 ? 'Member added' : `${picked.size} members added`,
                      where,
                    )
                    onClose()
                  },
                  onError: (e) => toast.error('Could not add members', (e as Error).message),
                },
              )
            }
          >
            Add {picked.size > 0 ? picked.size : ''}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
