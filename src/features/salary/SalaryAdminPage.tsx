import { useState } from 'react'
import { Calculator, FileText, Pencil, Plus, Settings2, Trash2, History } from 'lucide-react'
import {
  parseComponents,
  useAddAdjustment,
  useAdjustments,
  useComputeFnf,
  useDeleteAdjustment,
  useDeletePayslipTemplate,
  useUpdateAdjustment,
  useComputeSalary,
  useSalaryProfile,
  useSalaryRun,
  canEditRuns,
  isManualRun,
  threeQuarterDays,
  usePayslipTemplates,
  useSavePayslipTemplate,
  useUpsertSalaryProfile,
  type FnfSettlement,
  type PayslipTemplate,
  type SalaryAdjustment,
  type SalaryComponent,
  type SalaryRun,
} from './hooks'
import { SalaryCalculation, SundayHolidaySwitch } from './SalaryCalculation'
import { rupees } from './money'
import { EditPayslipModal, PayslipHistoryModal } from './EditPayslip'
import { downloadPayslip } from './payslipPdf'
import { generateLetterPdf } from '@/lib/pdfLetter'
import { useUsers } from '@/features/admin/users/hooks'
import { useProfile } from '@/features/rbac/profile-context'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

function currentMonth() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
    .format(new Date())
    .slice(0, 7)
}

export function SalaryAdminPage() {
  const { hasPermission } = useProfile()
  const canManage = hasPermission('salary.manage')
  const { data: users = [] } = useUsers()
  const [userId, setUserId] = useState('')
  const [month, setMonth] = useState(currentMonth())
  const { data: payslipTemplates = [] } = usePayslipTemplates()
  const [templateId, setTemplateId] = useState('')
  // 'new' creates a template; a template row edits that template.
  const [templateModal, setTemplateModal] = useState<PayslipTemplate | 'new' | null>(null)
  const [deletingTemplate, setDeletingTemplate] = useState<PayslipTemplate | null>(null)
  const deleteTemplate = useDeletePayslipTemplate()
  const selectedTemplate =
    payslipTemplates.find((template) => template.id === templateId) ??
    payslipTemplates.find((template) => template.is_default) ??
    payslipTemplates[0]
  const effectiveUser = userId || users[0]?.id || ''

  const { data: adjustments = [] } = useAdjustments(effectiveUser, `${month}-01`)
  const compute = useComputeSalary()
  const toast = useToast()
  // The stored payslip for this employee and month shows as soon as the page
  // opens; Compute (and every change below) replaces it with a fresh one.
  const { data: savedRun } = useSalaryRun(effectiveUser || null, month)
  const run: SalaryRun | null = savedRun ?? null

  const [editRun, setEditRun] = useState(false)
  const [historyRun, setHistoryRun] = useState(false)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const canEditRun = canManage || hasPermission('salary.edit')
  const manual = !!run && isManualRun(run)

  const runCompute = (announce: boolean, overwriteManual = false) => {
    if (!effectiveUser || !canManage) return
    if (manual && !overwriteManual) {
      // A payslip edited by hand is never replaced without asking.
      if (announce) setConfirmReplace(true)
      else
        toast.info(
          'This payslip was edited by hand and was not recalculated',
          'Click Compute to replace it.',
        )
      return
    }
    compute.mutate(
      { userId: effectiveUser, month, overwriteManual },
      {
        onSuccess: () => {
          setConfirmReplace(false)
          if (announce) toast.success('Salary computed')
        },
        onError: (e) => toast.error('Compute failed', (e as Error).message),
      },
    )
  }

  return (
    <div data-testid="salary-admin-page">
      <PageHeader title="Salary" description="Policy-driven salary, computed server-side." />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="salary-user">Employee</Label>
          <Select
            id="salary-user"
            data-testid="salary-user-select"
            value={effectiveUser}
            onChange={(e) => setUserId(e.target.value)}
            className="w-56"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name || u.email}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="salary-month">Month</Label>
          <Input
            id="salary-month"
            data-testid="salary-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-44"
          />
        </div>
        <Button
          data-testid="compute-salary"
          loading={compute.isPending}
          disabled={!canManage}
          onClick={() => runCompute(true)}
        >
          <Calculator className="size-4" /> Compute
        </Button>
        <div>
          <Label htmlFor="payslip-template">Payslip template</Label>
          <Select
            id="payslip-template"
            value={selectedTemplate?.id ?? ''}
            onChange={(event) => setTemplateId(event.target.value)}
            className="w-48"
          >
            {payslipTemplates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </Select>
        </div>
        {canManage && selectedTemplate && (
          <div className="flex items-center gap-1 self-center pt-5">
            <button
              type="button"
              data-testid="edit-payslip-template"
              aria-label={`Edit template ${selectedTemplate.name}`}
              title="Edit this template"
              className="hover:text-brand-600 rounded-md p-1.5 text-slate-400"
              onClick={() => setTemplateModal(selectedTemplate)}
            >
              <Pencil className="size-4" />
            </button>
            <button
              type="button"
              data-testid="delete-payslip-template"
              aria-label={`Delete template ${selectedTemplate.name}`}
              title={
                payslipTemplates.length <= 1
                  ? 'The last template cannot be deleted'
                  : 'Delete this template'
              }
              disabled={payslipTemplates.length <= 1}
              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400"
              onClick={() => setDeletingTemplate(selectedTemplate)}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        )}
        {canManage && (
          <Button
            variant="outline"
            data-testid="new-payslip-template"
            onClick={() => setTemplateModal('new')}
          >
            <Settings2 className="size-4" /> Customize format
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <BaseSalaryCard
          key={effectiveUser}
          userId={effectiveUser}
          month={month}
          canManage={canManage}
          adjustments={adjustments}
          onChanged={() => runCompute(false)}
        />

        <Card className="lg:col-span-2">
          <CardBody>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-500">Computed payslip</p>
              <SundayHolidaySwitch canManage={canManage} onChanged={() => runCompute(false)} />
            </div>
            {!run ? (
              <p className="text-sm text-slate-400" data-testid="salary-prompt">
                No payslip computed for this employee and month yet — click Compute.
              </p>
            ) : (
              <div data-testid="salary-result">
                <div className="mb-4 flex flex-wrap items-start gap-8">
                  <div>
                    <p className="text-xs text-slate-500">Gross</p>
                    <p className="text-2xl font-bold text-slate-900" data-testid="salary-gross">
                      {rupees(run.gross)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Net</p>
                    <p className="text-2xl font-bold text-emerald-700" data-testid="salary-net">
                      {rupees(run.net)}
                    </p>
                  </div>
                  {manual && (
                    <div className="max-w-xs text-xs text-slate-500" data-testid="payslip-manual">
                      <Badge tone="amber">Edited by hand</Badge>
                      <p className="mt-1">
                        {String((run.breakdown as Record<string, unknown> | null)?.manualReason ?? '')}
                      </p>
                    </div>
                  )}
                  {canEditRun && canEditRuns(run) && (
                    <div className="ml-auto flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid="edit-payslip"
                        onClick={() => setEditRun(true)}
                      >
                        <Pencil className="size-4" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid="payslip-history"
                        onClick={() => setHistoryRun(true)}
                      >
                        <History className="size-4" /> History
                      </Button>
                    </div>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <Stat label="Present" value={run.present_days} />
                  <Stat label="Quarter leave (¾ paid)" value={threeQuarterDays(run)} />
                  <Stat label="Half" value={run.half_days} />
                  <Stat label="Quarter day (¼ paid)" value={run.quarter_days} />
                  <Stat label="Absent" value={run.absent_days} />
                  <Stat label="Paid leave" value={run.paid_leave_days} />
                  <Stat
                    label="Sundays paid"
                    value={Number((run.breakdown as Record<string, unknown> | null)?.sundays ?? 0)}
                  />
                  <Stat
                    label="Holidays paid"
                    value={Number((run.breakdown as Record<string, unknown> | null)?.holidays ?? 0)}
                  />
                  <Stat label="Late" value={run.late_count} />
                  <Stat label="Overtime (min)" value={run.overtime_minutes} />
                  <Stat label="Planning gaps" value={run.planning_noncompliant_days} />
                  <Stat label="Base earned" value={rupees(run.base_earned)} />
                  <Stat label="Overtime pay" value={rupees(run.overtime_pay)} />
                  <Stat label="Incentives" value={rupees(run.incentives)} />
                  <Stat label="Increments" value={rupees(run.increments)} />
                  <Stat label="Penalties" value={rupees(run.penalties)} />
                  <Stat label="PF" value={rupees(run.pf)} />
                  <Stat label="ESIC" value={rupees(run.esic)} />
                  <Stat label="Prof. tax" value={rupees(run.professional_tax)} />
                  <Stat label="TDS" value={rupees(run.tds)} />
                </dl>
                <SalaryCalculation run={run} />
                <div className="mt-4">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="download-payslip"
                    onClick={() => {
                      const person = users.find((u) => u.id === effectiveUser)
                      void downloadPayslip({
                        run,
                        employee: {
                          name: person?.full_name || person?.email || 'Employee',
                          code: person?.employee_code,
                        },
                        template: selectedTemplate,
                      }).catch((err) =>
                        toast.error('Could not create the slip', (err as Error).message),
                      )
                    }}
                  >
                    <FileText className="size-4" /> Download payslip
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <FnfSection canManage={canManage} />
      {editRun && run && <EditPayslipModal run={run} onClose={() => setEditRun(false)} />}
      {historyRun && run && <PayslipHistoryModal run={run} onClose={() => setHistoryRun(false)} />}
      {confirmReplace && (
        <ConfirmDialog
          title="Replace the edited payslip?"
          testid="replace-payslip-dialog"
          confirmLabel="Recalculate"
          loading={compute.isPending}
          onClose={() => setConfirmReplace(false)}
          message={
            <p>
              This payslip was edited by hand. Compute replaces those changes with the calculated
              figures. The edited version stays in its history.
            </p>
          }
          onConfirm={() => runCompute(true, true)}
        />
      )}
      {templateModal && (
        <PayslipTemplateModal
          existing={templateModal === 'new' ? null : templateModal}
          onClose={() => setTemplateModal(null)}
        />
      )}
      {deletingTemplate && (
        <ConfirmDialog
          title="Delete payslip template"
          testid="delete-payslip-template-dialog"
          confirmLabel="Delete template"
          loading={deleteTemplate.isPending}
          onClose={() => setDeletingTemplate(null)}
          message={
            <p>
              Delete the payslip template{' '}
              <span className="font-semibold text-slate-900">{deletingTemplate.name}</span>?
              {deletingTemplate.is_default && ' Another template becomes the default.'} This cannot
              be undone.
            </p>
          }
          onConfirm={() =>
            deleteTemplate.mutate(deletingTemplate.id, {
              onSuccess: () => {
                toast.success('Payslip template deleted')
                if (templateId === deletingTemplate.id) setTemplateId('')
                setDeletingTemplate(null)
              },
              onError: (error) => toast.error('Delete failed', (error as Error).message),
            })
          }
        />
      )}
    </div>
  )
}

function PayslipTemplateModal({
  existing,
  onClose,
}: {
  existing: PayslipTemplate | null
  onClose: () => void
}) {
  const save = useSavePayslipTemplate()
  const toast = useToast()
  const [name, setName] = useState(existing?.name ?? '')
  const [letterhead, setLetterhead] = useState(existing?.letterhead ?? '')
  const [logoUrl, setLogoUrl] = useState(existing?.logo_url ?? '')
  const [footer, setFooter] = useState(existing?.footer ?? '')
  const [body, setBody] = useState(
    existing?.body_template ??
      'Pay period: {{month}}\nGross: {{gross}}\nNet: {{net}}\nEarnings: {{earnings}}\nDeductions: {{deductions}}',
  )
  // New templates become the default (as before). The current default stays
  // default — pick another template as default to change it.
  const [isDefault, setIsDefault] = useState(existing ? existing.is_default : true)
  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? 'Edit payslip template' : 'New payslip template'}
      testid="payslip-template-modal"
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(
            {
              id: existing?.id,
              name,
              letterhead,
              logo_url: logoUrl || null,
              body_template: body,
              footer: footer || null,
              is_default: isDefault,
            },
            {
              onSuccess: () => {
                toast.success('Payslip template saved')
                onClose()
              },
              onError: (error) => toast.error('Save failed', (error as Error).message),
            },
          )
        }}
      >
        <div>
          <Label>Template name</Label>
          <Input
            data-testid="payslip-template-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div>
          <Label>Letterhead / company name</Label>
          <Input value={letterhead} onChange={(event) => setLetterhead(event.target.value)} />
        </div>
        <div>
          <Label>Logo URL</Label>
          <Input
            type="url"
            value={logoUrl}
            onChange={(event) => setLogoUrl(event.target.value)}
            placeholder="https://…/logo.png"
          />
        </div>
        <div>
          <Label>Customized format</Label>
          <Textarea
            rows={6}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
          />
        </div>
        <div>
          <Label>Footer</Label>
          <Input value={footer} onChange={(event) => setFooter(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            data-testid="payslip-template-default"
            checked={isDefault}
            disabled={!!existing?.is_default}
            onChange={(event) => setIsDefault(event.target.checked)}
          />
          Use as the default template
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-payslip-template" loading={save.isPending}>
            Save template
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function FnfSection({ canManage }: { canManage: boolean }) {
  const { data: users = [] } = useUsers()
  const compute = useComputeFnf()
  const toast = useToast()
  const [userId, setUserId] = useState('')
  const [lastDay, setLastDay] = useState('')
  const [result, setResult] = useState<FnfSettlement | null>(null)
  const effectiveUser = userId || users[0]?.id || ''

  return (
    <div className="mt-8" data-testid="fnf-section">
      <h2 className="mb-3 text-lg font-semibold text-slate-900">Full &amp; Final settlement</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="fnf-user">Employee</Label>
          <Select
            id="fnf-user"
            data-testid="fnf-user-select"
            value={effectiveUser}
            onChange={(e) => setUserId(e.target.value)}
            className="w-48"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name || u.email}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="fnf-date">Last working day</Label>
          <Input
            id="fnf-date"
            data-testid="fnf-date"
            type="date"
            value={lastDay}
            onChange={(e) => setLastDay(e.target.value)}
            className="w-44"
          />
        </div>
        <Button
          data-testid="compute-fnf"
          disabled={!canManage || !lastDay}
          loading={compute.isPending}
          onClick={() =>
            compute.mutate(
              { userId: effectiveUser, lastWorkingDate: lastDay },
              {
                onSuccess: (r) => {
                  setResult(r)
                  toast.success('F&F computed')
                },
                onError: (e) => toast.error('Failed', (e as Error).message),
              },
            )
          }
        >
          <Calculator className="size-4" /> Compute F&amp;F
        </Button>
      </div>

      {result && (
        <div className="mt-4 flex flex-wrap items-center gap-6" data-testid="fnf-result">
          <Stat label="Final salary" value={rupees(result.final_salary)} />
          <Stat label="Leave encashment" value={rupees(result.leave_encashment)} />
          <Stat label="Dues" value={rupees(result.dues)} />
          <div>
            <p className="text-xs text-slate-500">Net payable</p>
            <p className="text-2xl font-bold text-emerald-700" data-testid="fnf-net">
              {result.net_payable}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            data-testid="generate-fnf-letter"
            onClick={() =>
              generateLetterPdf(`fnf-${effectiveUser}`, 'Full & Final Settlement', [
                `Last working day: ${result.last_working_date}`,
                `Final salary: ${result.final_salary}`,
                `Leave encashment: ${result.leave_encashment}`,
                `Dues recovered: ${result.dues}`,
                `Net payable: ${result.net_payable}`,
              ])
            }
          >
            <FileText className="size-4" /> Generate F&amp;F letter
          </Button>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-1">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{value}</dd>
    </div>
  )
}

const DEFAULT_COMPONENTS: SalaryComponent[] = [
  { label: 'Basic', kind: 'earning', amount: 0 },
  { label: 'HRA', kind: 'earning', amount: 0 },
  { label: 'Special allowance', kind: 'earning', amount: 0 },
  { label: 'Provident fund', kind: 'deduction', amount: 0 },
]

interface BaseSalaryCardProps {
  userId: string
  month: string
  canManage: boolean
  adjustments: SalaryAdjustment[]
  /** Salary or an adjustment changed — the payslip needs recalculating. */
  onChanged: () => void
}

/**
 * Waits for the employee's stored salary before showing the editable rows.
 * The rows used to be seeded on the first render, before the salary had
 * loaded, so the card showed 0 everywhere — and Save would then have written
 * those zeros over the real salary.
 */
function BaseSalaryCard(props: BaseSalaryCardProps) {
  const { data: profile, isLoading, isError } = useSalaryProfile(props.userId || null)
  if (!props.userId || isLoading || isError) {
    return (
      <Card>
        <CardBody data-testid="salary-breakdown-loading">
          <p className="text-sm font-medium text-slate-500">Salary breakdown</p>
          <p className="mt-2 text-sm text-slate-400">
            {isError ? 'Could not load this salary. Refresh the page.' : 'Loading salary…'}
          </p>
        </CardBody>
      </Card>
    )
  }
  return <SalaryBreakdownEditor {...props} profile={profile ?? null} />
}

function SalaryBreakdownEditor({
  userId,
  month,
  canManage,
  adjustments,
  onChanged,
  profile,
}: BaseSalaryCardProps & {
  profile: { components: unknown; monthly_ctc: number | null } | null
}) {
  const upsertProfile = useUpsertSalaryProfile()
  const toast = useToast()

  // Draft pattern (keyed by userId via parent `key`): seed from stored breakdown;
  // fall back to a single Basic = monthly_ctc row for legacy CTC-only profiles.
  const stored = parseComponents(profile?.components)
  const initial =
    stored.length > 0
      ? stored
      : profile?.monthly_ctc
        ? [{ label: 'Basic', kind: 'earning' as const, amount: Number(profile.monthly_ctc) }]
        : DEFAULT_COMPONENTS
  const [rows, setRows] = useState<SalaryComponent[]>(initial)

  const gross = rows
    .filter((r) => r.kind === 'earning')
    .reduce((s, r) => s + Number(r.amount || 0), 0)
  const deductions = rows
    .filter((r) => r.kind === 'deduction')
    .reduce((s, r) => s + Number(r.amount || 0), 0)
  const net = gross - deductions

  const update = (i: number, patch: Partial<SalaryComponent>) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  const remove = (i: number) => setRows((rs) => rs.filter((_, idx) => idx !== i))
  const add = () => setRows((rs) => [...rs, { label: '', kind: 'earning', amount: 0 }])

  return (
    <Card>
      <CardBody className="space-y-3" data-testid="salary-breakdown-card">
        <p className="text-sm font-medium text-slate-500">Salary breakdown</p>

        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5" data-testid="salary-component-row">
              <Input
                aria-label="Component name"
                data-testid="component-label"
                placeholder="Component"
                value={r.label}
                onChange={(e) => update(i, { label: e.target.value })}
                disabled={!canManage}
                className="h-9 flex-1"
              />
              <Select
                aria-label="Component type"
                data-testid="component-kind"
                value={r.kind}
                onChange={(e) => update(i, { kind: e.target.value as SalaryComponent['kind'] })}
                disabled={!canManage}
                className="h-9 w-28"
              >
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
              </Select>
              <Input
                aria-label="Component amount"
                data-testid="component-amount"
                type="number"
                value={r.amount}
                onChange={(e) => update(i, { amount: Number(e.target.value) })}
                disabled={!canManage}
                className="h-9 w-24"
              />
              <button
                type="button"
                aria-label="Remove component"
                data-testid="remove-component"
                className="rounded p-1 text-slate-400 hover:text-red-600 disabled:opacity-40"
                disabled={!canManage}
                onClick={() => remove(i)}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>

        {canManage && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="add-component"
            onClick={add}
          >
            <Plus className="size-4" /> Add component
          </Button>
        )}

        <dl className="rounded-lg bg-slate-50 p-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Monthly salary (gross earnings)</dt>
            <dd className="font-medium text-slate-800" data-testid="breakdown-gross">
              {rupees(gross)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Deductions</dt>
            <dd className="font-medium text-slate-800" data-testid="breakdown-deductions">
              {rupees(deductions)}
            </dd>
          </div>
          <div className="mt-1 flex justify-between border-t border-slate-200 pt-1">
            <dt className="font-medium text-slate-600">Net (in-hand)</dt>
            <dd className="font-bold text-emerald-700" data-testid="breakdown-net">
              {rupees(net)}
            </dd>
          </div>
        </dl>

        <Button
          data-testid="save-breakdown"
          className="w-full"
          disabled={!canManage}
          loading={upsertProfile.isPending}
          onClick={() =>
            upsertProfile.mutate(
              { userId, components: rows.filter((r) => r.label.trim()) },
              {
                onSuccess: () => {
                  toast.success('Salary saved', 'The payslip is recalculated with it.')
                  onChanged()
                },
                onError: (e) => toast.error('Save failed', (e as Error).message),
              },
            )
          }
        >
          Save breakdown
        </Button>

        <AdjustmentForm userId={userId} month={month} onChanged={onChanged} />
        <AdjustmentList adjustments={adjustments} canManage={canManage} onChanged={onChanged} />
      </CardBody>
    </Card>
  )
}

function AdjustmentForm({
  userId,
  month,
  onChanged,
}: {
  userId: string
  month: string
  onChanged: () => void
}) {
  const add = useAddAdjustment()
  const toast = useToast()
  const [kind, setKind] = useState<'incentive' | 'penalty' | 'increment'>('incentive')
  const [amount, setAmount] = useState('')

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate(
          { userId, periodMonth: `${month}-01`, kind, amount: Number(amount) },
          {
            onSuccess: () => {
              toast.success('Adjustment added')
              setAmount('')
              onChanged()
            },
            onError: (err) => toast.error('Failed', (err as Error).message),
          },
        )
      }}
    >
      <div>
        <Label className="text-xs">Adjustment</Label>
        <Select
          data-testid="adj-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
          className="h-9"
        >
          <option value="incentive">Incentive</option>
          <option value="penalty">Penalty</option>
          <option value="increment">Increment</option>
        </Select>
      </div>
      <Input
        data-testid="adj-amount"
        type="number"
        placeholder="Amount"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="h-9 w-28"
        required
      />
      <Button type="submit" size="sm" data-testid="add-adj" loading={add.isPending}>
        <Plus className="size-4" />
      </Button>
    </form>
  )
}

type AdjustmentKind = 'incentive' | 'penalty' | 'increment'

/** This month's incentives / penalties / increments, each editable and deletable. */
function AdjustmentList({
  adjustments,
  canManage,
  onChanged,
}: {
  adjustments: SalaryAdjustment[]
  canManage: boolean
  onChanged: () => void
}) {
  const remove = useDeleteAdjustment()
  const toast = useToast()
  const [editing, setEditing] = useState<SalaryAdjustment | null>(null)
  const [deleting, setDeleting] = useState<SalaryAdjustment | null>(null)

  return (
    <>
      <ul className="space-y-1 text-sm" data-testid="adjustment-list">
        {adjustments.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2" data-testid="adjustment-row">
            <Badge tone={a.kind === 'penalty' ? 'red' : a.kind === 'incentive' ? 'green' : 'blue'}>
              {a.kind}
            </Badge>
            {a.note && <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{a.note}</span>}
            <span className="ml-auto flex items-center gap-1">
              <span data-testid="adjustment-amount">{rupees(a.amount)}</span>
              {canManage && (
                <>
                  <button
                    type="button"
                    data-testid="edit-adjustment"
                    aria-label={`Edit ${a.kind} of ${rupees(a.amount)}`}
                    className="hover:text-brand-600 rounded p-1 text-slate-400"
                    onClick={() => setEditing(a)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="delete-adjustment"
                    aria-label={`Delete ${a.kind} of ${rupees(a.amount)}`}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => setDeleting(a)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>

      {editing && (
        <AdjustmentEditModal
          adjustment={editing}
          onClose={() => setEditing(null)}
          onChanged={onChanged}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete adjustment"
          testid="delete-adjustment-dialog"
          confirmLabel="Delete"
          loading={remove.isPending}
          onClose={() => setDeleting(null)}
          message={
            <p>
              Delete the {deleting.kind} of{' '}
              <span className="font-semibold text-slate-900">{rupees(deleting.amount)}</span>? The
              payslip is recalculated without it.
            </p>
          }
          onConfirm={() =>
            remove.mutate(deleting.id, {
              onSuccess: () => {
                toast.success('Adjustment deleted')
                setDeleting(null)
                onChanged()
              },
              onError: (err) => toast.error('Delete failed', (err as Error).message),
            })
          }
        />
      )}
    </>
  )
}

function AdjustmentEditModal({
  adjustment,
  onClose,
  onChanged,
}: {
  adjustment: SalaryAdjustment
  onClose: () => void
  onChanged: () => void
}) {
  const update = useUpdateAdjustment()
  const toast = useToast()
  const [kind, setKind] = useState<AdjustmentKind>(adjustment.kind as AdjustmentKind)
  const [amount, setAmount] = useState(String(adjustment.amount))
  const [note, setNote] = useState(adjustment.note ?? '')

  return (
    <Modal open onClose={onClose} title="Edit adjustment" testid="adjustment-edit-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate(
            { id: adjustment.id, kind, amount: Number(amount), note: note.trim() },
            {
              onSuccess: () => {
                toast.success('Adjustment updated', 'The payslip is recalculated with it.')
                onClose()
                onChanged()
              },
              onError: (err) => toast.error('Save failed', (err as Error).message),
            },
          )
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="adj-edit-kind">Type</Label>
            <Select
              id="adj-edit-kind"
              data-testid="adj-edit-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as AdjustmentKind)}
            >
              <option value="incentive">Incentive</option>
              <option value="penalty">Penalty</option>
              <option value="increment">Increment</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="adj-edit-amount">Amount (₹)</Label>
            <Input
              id="adj-edit-amount"
              data-testid="adj-edit-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <Label htmlFor="adj-edit-note">Note</Label>
          <Input
            id="adj-edit-note"
            data-testid="adj-edit-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-adjustment" loading={update.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
