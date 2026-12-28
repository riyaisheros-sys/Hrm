import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import {
  saveEmployeePersonal,
  uploadProfilePicture,
  useCreateEmployee,
  useUpdateProfile,
  useUsers,
} from './hooks'
import {
  EMPLOYEE_TYPES,
  EXPERIENCE,
  FormRow,
  FormSection,
  GENDERS,
  MARITAL,
  RadioGroup,
  extraFrom,
  personalValues,
  type EmployeeExtra,
} from './employeeForm'
import { LeaveQuotaFields } from './UsersPage'
import { useLeaveTypes, type LeaveType } from '@/features/leave/hooks'
import { useRoles } from '@/features/admin/roles/hooks'
import { useDepartments, useTeams } from '@/features/admin/hierarchy/hooks'
import { PerformancePicker } from '@/features/performance/PerformancePicker'
import { setUserPerformanceItems } from '@/features/performance/hooks'
import { useUpsertSalaryProfile } from '@/features/salary/hooks'
import { useProfile } from '@/features/rbac/profile-context'
import { useToast } from '@/components/ui/toast-context'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { Checkbox } from '@/components/ui/Checkbox'
import { FileInput } from '@/components/ui/FileInput'
import { managerOptions, useManagerCandidateIds } from '@/lib/managers'

/** Add Employee as a full page, in the sections an HR system uses. */
export function AddEmployeePage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { hasPermission } = useProfile()
  const canSetSalary = hasPermission('salary.edit') || hasPermission('salary.manage')
  const create = useCreateEmployee()
  const updateProfile = useUpdateProfile()
  const upsertSalary = useUpsertSalaryProfile()
  const { data: users = [] } = useUsers()
  const managerIds = useManagerCandidateIds(users)
  const { data: roles = [] } = useRoles()
  const { data: departments = [] } = useDepartments()
  const { data: teams = [] } = useTeams()
  const { data: leaveTypes = [] } = useLeaveTypes()
  // The new work / personal fields need the employee-details database update.
  const detailsSupported = users.length === 0 || 'employee_type' in users[0]

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [employeeCode, setEmployeeCode] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [teamId, setTeamId] = useState('')
  const [managerId, setManagerId] = useState('')
  const [ctc, setCtc] = useState('')
  const [extra, setExtra] = useState<EmployeeExtra>(() => extraFrom(null, null))
  const [sameAddress, setSameAddress] = useState(false)
  const [roleIds, setRoleIds] = useState<Set<string>>(new Set())
  const [designationId, setDesignationId] = useState('')
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
  const [kraValue, setKraValue] = useState('')
  const [kpiValue, setKpiValue] = useState('')
  const [quotaOverrides, setQuotaOverrides] = useState<Record<string, string>>({})
  const [pictureFiles, setPictureFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const set = (key: keyof EmployeeExtra, value: string) => setExtra((e) => ({ ...e, [key]: value }))
  const quotaBaseline = (t: LeaveType) => Number(t.default_annual_quota)
  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim()

  async function submit() {
    setSaving(true)
    try {
      const created = await create.mutateAsync({
        email: email.trim(),
        password,
        fullName,
        employeeCode: employeeCode.trim() || undefined,
        departmentId: departmentId || null,
        teamId: teamId || null,
        managerId: managerId || null,
        roleIds: [...roleIds],
        leaveQuotas: leaveTypes.map((t) => ({
          leaveTypeId: t.id,
          allocated: Number(quotaOverrides[t.id] ?? quotaBaseline(t)) || 0,
        })),
        kra_value: kraValue.trim() ? Number(kraValue) : null,
        kpi_value: kpiValue.trim() ? Number(kpiValue) : null,
      })
      const userId = created.userId
      // The account exists now; anything below that fails is reported, not lost.
      const failed: string[] = []
      const attempt = async (what: string, run: () => Promise<unknown>) => {
        try {
          await run()
        } catch {
          failed.push(what)
        }
      }
      const personal = { ...extra, permanent_address: sameAddress ? extra.present_address : extra.permanent_address }
      await attempt('work details', () =>
        updateProfile.mutateAsync({
          id: userId,
          phone: extra.phone.trim() || null,
          // Saved here too: older versions of the create function ignore them.
          ...(kraValue.trim() ? { kra_value: Number(kraValue) } : {}),
          ...(kpiValue.trim() ? { kpi_value: Number(kpiValue) } : {}),
          ...(designationId ? { designation_id: designationId } : {}),
          ...(detailsSupported
            ? {
                employee_type: extra.employee_type || null,
                work_location: extra.work_location.trim() || null,
                date_of_joining: extra.date_of_joining || null,
                work_experience: extra.work_experience || null,
              }
            : {}),
        }),
      )
      if (detailsSupported && Object.values(personalValues(personal)).some((v) => v))
        await attempt('personal details', () => saveEmployeePersonal(userId, personalValues(personal)))
      if (pictureFiles[0]) await attempt('photo', () => uploadProfilePicture(userId, pictureFiles[0]))
      if (selectedItems.size)
        await attempt('KRA / KPI', () => setUserPerformanceItems(userId, [...selectedItems]))
      if (canSetSalary && Number(ctc) > 0)
        await attempt('salary', () =>
          upsertSalary.mutateAsync({
            userId,
            components: [{ label: 'Basic', kind: 'earning', amount: Math.round(Number(ctc)) }],
          }),
        )
      if (failed.length)
        toast.error(`Employee created, but these were not saved: ${failed.join(', ')}`, 'Open Edit to add them.')
      else toast.success('Employee created', 'Share the temporary password privately.')
      navigate('/admin/users')
    } catch (err) {
      toast.error('Could not create employee', (err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div data-testid="add-employee-modal">
      <div className="mb-4 flex items-center gap-3">
        <Link
          to="/admin/users"
          aria-label="Back to users"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-2xl font-bold text-slate-900">Add Employee</h1>
      </div>

      <Card>
        <form
          className="px-6"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <FormSection title="Basic Information" testid="emp-basic">
            <FormRow label="Name" htmlFor="new-emp-first" required>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Input
                    id="new-emp-first"
                    data-testid="new-emp-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                  <p className="mt-0.5 text-xs text-slate-400">First name</p>
                </div>
                <div>
                  <Input
                    data-testid="new-emp-last-name"
                    aria-label="Last name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                  <p className="mt-0.5 text-xs text-slate-400">Last name</p>
                </div>
              </div>
            </FormRow>
            {detailsSupported && (
              <FormRow label="Gender">
                <RadioGroup
                  name="new-emp-gender"
                  value={extra.gender}
                  options={GENDERS}
                  onChange={(v) => set('gender', v)}
                />
              </FormRow>
            )}
            {detailsSupported && (
              <FormRow label="Personal email" htmlFor="new-emp-personal-email">
                <Input
                  id="new-emp-personal-email"
                  data-testid="new-emp-personal-email"
                  type="email"
                  value={extra.personal_email}
                  onChange={(e) => set('personal_email', e.target.value)}
                />
              </FormRow>
            )}
            <FormRow label="Mobile number" htmlFor="new-emp-phone">
              <Input
                id="new-emp-phone"
                data-testid="new-emp-phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={extra.phone}
                onChange={(e) => set('phone', e.target.value)}
              />
            </FormRow>
            <FormRow label="Photo" htmlFor="new-emp-picture" full>
              <FileInput
                id="new-emp-picture"
                testid="new-emp-picture"
                accept="image/*"
                files={pictureFiles}
                onChange={setPictureFiles}
                hint="JPG or PNG"
              />
            </FormRow>
          </FormSection>

          <FormSection title="Work Information" testid="emp-work">
            <FormRow label="Employee ID" htmlFor="new-emp-code">
              <Input
                id="new-emp-code"
                data-testid="new-emp-code"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
              />
            </FormRow>
            {detailsSupported && (
              <FormRow label="Employee type" htmlFor="new-emp-type">
                <Select
                  id="new-emp-type"
                  data-testid="new-emp-type"
                  value={extra.employee_type}
                  onChange={(e) => set('employee_type', e.target.value)}
                >
                  <option value="">-Select-</option>
                  {EMPLOYEE_TYPES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </FormRow>
            )}
            <FormRow
              label="Official email"
              htmlFor="new-emp-email"
              required
              hint="Used to sign in."
            >
              <Input
                id="new-emp-email"
                data-testid="new-emp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormRow>
            <FormRow
              label="Temporary password"
              htmlFor="new-emp-password"
              required
              hint="At least 8 characters. Share it privately."
            >
              <div className="relative">
                <Input
                  id="new-emp-password"
                  data-testid="new-emp-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-2 right-2 text-slate-400 hover:text-slate-700"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FormRow>
            {detailsSupported && (
              <FormRow label="Location" htmlFor="new-emp-location">
                <Input
                  id="new-emp-location"
                  data-testid="new-emp-location"
                  placeholder="e.g. Indore office"
                  value={extra.work_location}
                  onChange={(e) => set('work_location', e.target.value)}
                />
              </FormRow>
            )}
            {detailsSupported && (
              <FormRow label="Date of joining" htmlFor="new-emp-doj">
                <Input
                  id="new-emp-doj"
                  data-testid="new-emp-doj"
                  type="date"
                  value={extra.date_of_joining}
                  onChange={(e) => set('date_of_joining', e.target.value)}
                />
              </FormRow>
            )}
            <FormRow label="Department" htmlFor="new-emp-dept">
              <Select
                id="new-emp-dept"
                data-testid="new-emp-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">-Select-</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </FormRow>
            <FormRow label="Sub-Department" htmlFor="new-emp-team">
              <Select
                id="new-emp-team"
                data-testid="new-emp-team"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">-Select-</option>
                {teams
                  .filter((t) => !departmentId || t.department_id === departmentId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </Select>
            </FormRow>
            <FormRow label="Reporting to" htmlFor="new-emp-manager">
              <Select
                id="new-emp-manager"
                data-testid="new-emp-manager"
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
              >
                <option value="">-Select-</option>
                {managerOptions(
                  users.filter((u) => u.status === 'active'),
                  managerIds,
                  [managerId],
                ).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name || u.email}
                    </option>
                  ))}
              </Select>
            </FormRow>
            {canSetSalary && (
              <FormRow label="Monthly salary (₹)" htmlFor="new-emp-ctc" hint="Saved as Basic; split it into heads on the Salary page.">
                <Input
                  id="new-emp-ctc"
                  data-testid="new-emp-ctc"
                  type="number"
                  min={0}
                  step={1}
                  value={ctc}
                  onChange={(e) => setCtc(e.target.value)}
                />
              </FormRow>
            )}
            {detailsSupported && (
              <FormRow label="Work experience">
                <RadioGroup
                  name="new-emp-experience"
                  value={extra.work_experience}
                  options={EXPERIENCE}
                  onChange={(v) => set('work_experience', v)}
                />
              </FormRow>
            )}
          </FormSection>

          {detailsSupported && (
            <FormSection title="Personal Information" testid="emp-personal">
              <FormRow label="Date of birth" htmlFor="new-emp-dob">
                <Input
                  id="new-emp-dob"
                  data-testid="new-emp-dob"
                  type="date"
                  value={extra.date_of_birth}
                  onChange={(e) => set('date_of_birth', e.target.value)}
                />
              </FormRow>
              <FormRow label="Marital status" htmlFor="new-emp-marital">
                <Select
                  id="new-emp-marital"
                  data-testid="new-emp-marital"
                  value={extra.marital_status}
                  onChange={(e) => set('marital_status', e.target.value)}
                >
                  <option value="">-Select-</option>
                  {MARITAL.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </FormRow>
              <FormRow label="Present address" htmlFor="new-emp-address">
                <Textarea
                  id="new-emp-address"
                  data-testid="new-emp-address"
                  rows={2}
                  value={extra.present_address}
                  onChange={(e) => set('present_address', e.target.value)}
                />
              </FormRow>
              <FormRow label="Permanent address" htmlFor="new-emp-permanent">
                <Textarea
                  id="new-emp-permanent"
                  data-testid="new-emp-permanent"
                  rows={2}
                  disabled={sameAddress}
                  value={sameAddress ? extra.present_address : extra.permanent_address}
                  onChange={(e) => set('permanent_address', e.target.value)}
                />
                <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    className="accent-brand-600"
                    checked={sameAddress}
                    onChange={(e) => setSameAddress(e.target.checked)}
                  />
                  Same as present address
                </label>
              </FormRow>
              <FormRow label="Emergency contact" htmlFor="new-emp-emergency">
                <Input
                  id="new-emp-emergency"
                  data-testid="new-emp-emergency"
                  placeholder="Name"
                  value={extra.emergency_contact_name}
                  onChange={(e) => set('emergency_contact_name', e.target.value)}
                />
              </FormRow>
              <FormRow label="Emergency phone" htmlFor="new-emp-emergency-phone">
                <Input
                  id="new-emp-emergency-phone"
                  data-testid="new-emp-emergency-phone"
                  type="tel"
                  value={extra.emergency_contact_phone}
                  onChange={(e) => set('emergency_contact_phone', e.target.value)}
                />
              </FormRow>
            </FormSection>
          )}

          <FormSection title="Designation & KRA / KPI" testid="emp-performance">
            <div className="lg:col-span-2">
              <PerformancePicker
                idPrefix="new-emp"
                departmentId={departmentId}
                designationId={designationId}
                selected={selectedItems}
                onDesignationChange={(id, defaults) => {
                  setDesignationId(id)
                  if (id) setSelectedItems(defaults)
                }}
                onSelectedChange={setSelectedItems}
              />
            </div>
            <FormRow label="KRA target" htmlFor="ne-kra">
              <Input
                id="ne-kra"
                data-testid="new-emp-kra"
                type="number"
                inputMode="decimal"
                placeholder="e.g. 20"
                value={kraValue}
                onChange={(e) => setKraValue(e.target.value)}
              />
            </FormRow>
            <FormRow label="KPI target" htmlFor="ne-kpi">
              <Input
                id="ne-kpi"
                data-testid="new-emp-kpi"
                type="number"
                inputMode="decimal"
                placeholder="e.g. 85"
                value={kpiValue}
                onChange={(e) => setKpiValue(e.target.value)}
              />
            </FormRow>
          </FormSection>

          <FormSection title="Access & Leave" testid="emp-access">
            <FormRow label="Roles" full>
              <div className="grid gap-2 pt-2 sm:grid-cols-3">
                {roles.map((r) => (
                  <Checkbox
                    key={r.id}
                    id={`new-emp-role-${r.slug}`}
                    data-testid={`new-emp-role-${r.slug}`}
                    label={r.name}
                    checked={roleIds.has(r.id)}
                    onChange={(e) =>
                      setRoleIds((prev) => {
                        const next = new Set(prev)
                        if (e.target.checked) next.add(r.id)
                        else next.delete(r.id)
                        return next
                      })
                    }
                  />
                ))}
              </div>
            </FormRow>
            <div className="lg:col-span-2">
              <LeaveQuotaFields
                types={leaveTypes}
                baseline={quotaBaseline}
                overrides={quotaOverrides}
                onChange={(typeId, value) => setQuotaOverrides((prev) => ({ ...prev, [typeId]: value }))}
                testPrefix="new-quota"
              />
            </div>
          </FormSection>

          {!detailsSupported && (
            <p className="py-3 text-xs text-amber-700">
              Gender, joining date, location and personal details appear after the pending database
              update.
            </p>
          )}
          <div className="sticky bottom-0 -mx-6 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-6 py-4 backdrop-blur">
            <Button type="button" variant="outline" onClick={() => navigate('/admin/users')}>
              Cancel
            </Button>
            <Button type="submit" data-testid="create-employee-submit" loading={saving}>
              Create employee
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
