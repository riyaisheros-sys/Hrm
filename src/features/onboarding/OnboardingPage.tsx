import { useMemo, useState } from 'react'
import { FileText, Plus, Settings2, Tags } from 'lucide-react'
import { useLetterTypes, useTemplates, type OnboardingTemplate } from './hooks'
import { LetterTypesModal } from './LetterTypesModal'
import { TemplateModal } from './TemplateModal'
import { TemplateRowActions } from './TemplateRowActions'
import { useUsers } from '@/features/admin/users/hooks'
import { useDepartments, useTeams } from '@/features/admin/hierarchy/hooks'
import { DocumentComposer } from '@/features/documents/DocumentComposer'
import { DocumentFormatModal } from '@/features/documents/DocumentFormatModal'
import { formatDate } from '@/lib/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'

/** All known template variables with a nice label and example. */
const VARIABLE_LABELS: Record<string, string> = {
  full_name: 'Full name',
  employee_code: 'Employee code',
  date: 'Letter date',
  designation: 'Designation',
  department: 'Department',
  team: 'Sub-department',
  salary: 'Monthly salary (₹)',
  joining_date: 'Joining date',
  reporting_manager: 'Reporting manager',
  last_working_date: 'Last working date',
  address: 'Address',
  phone: 'Phone',
  email: 'Email',
}

export function OnboardingPage() {
  const { data: users = [] } = useUsers()
  const { data: letterTypes } = useLetterTypes('joining')
  const docTypes = letterTypes?.types ?? []
  const typeName = new Map(docTypes.map((d) => [d.code, d.name]))
  const { data: templates = [] } = useTemplates(letterTypes ? docTypes.map((d) => d.code) : null)
  const [typesOpen, setTypesOpen] = useState(false)
  const { data: departments = [] } = useDepartments()
  const { data: teams = [] } = useTeams()
  const [employeeId, setEmployeeId] = useState('')
  const effectiveUser = employeeId || users[0]?.id || ''
  const employee = users.find((u) => u.id === effectiveUser)
  const [tplOpen, setTplOpen] = useState(false)
  const [varsFor, setVarsFor] = useState<OnboardingTemplate | null>(null)
  const [formatOpen, setFormatOpen] = useState(false)

  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email)),
    [users],
  )

  /**
   * Seed what we can from the employee record; anything we can't fill the
   * admin will provide in the prompt dialog. Keys are lowercase variable
   * names matching the template placeholders.
   */
  function seededValuesFor(_tpl: OnboardingTemplate): Record<string, string> {
    if (!employee) return {}
    const dept = departments.find((d) => d.id === employee.department_id)?.name ?? ''
    const team = teams.find((t) => t.id === employee.team_id)?.name ?? ''
    const manager = users.find((u) => u.id === employee.reporting_manager_id)?.full_name ?? ''
    return {
      full_name: employee.full_name ?? '',
      employee_code: employee.employee_code ?? '',
      date: formatDate(new Date().toISOString().slice(0, 10)),
      designation: '',
      department: dept,
      team,
      salary: '',
      joining_date: '',
      reporting_manager: manager,
      last_working_date: '',
      address: '',
      phone: employee.phone ?? '',
      email: employee.email ?? '',
    }
  }

  return (
    <div data-testid="onboarding-page">
      <PageHeader
        title="Communication Templates"
        description="Reusable document templates — generate personalised letters for any employee. Variables in the body are filled in from the employee record and from a quick prompt for the rest."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              data-testid="document-format-button"
              onClick={() => setFormatOpen(true)}
            >
              <Settings2 className="size-4" /> Company format
            </Button>
            {letterTypes?.managed && (
              <Button
                variant="outline"
                data-testid="letter-types-button"
                onClick={() => setTypesOpen(true)}
              >
                <Tags className="size-4" /> Document types
              </Button>
            )}
            <Button data-testid="new-template-button" onClick={() => setTplOpen(true)}>
              <Plus className="size-4" /> New template
            </Button>
          </div>
        }
      />

      <div className="mb-4 w-64">
        <Label htmlFor="onb-emp">Generate for</Label>
        <Select
          id="onb-emp"
          data-testid="onboarding-employee-select"
          value={effectiveUser}
          onChange={(e) => setEmployeeId(e.target.value)}
        >
          {sortedUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name || u.email}
            </option>
          ))}
        </Select>
      </div>

      <Card>
        <CardBody>
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-slate-500 uppercase">
            Document templates
          </h2>
          <ul className="space-y-2">
            {templates.map((t) => (
              <li
                key={t.id}
                data-testid="template-row"
                className="flex items-center justify-between rounded-lg border border-slate-100 p-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <Badge tone="slate">{typeName.get(t.doc_type) ?? t.doc_type}</Badge>
                  {t.title}
                </span>
                <span className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid={`generate-doc-${t.doc_type}`}
                    disabled={!employee}
                    onClick={() => setVarsFor(t)}
                  >
                    <FileText className="size-4" /> Generate
                  </Button>
                  <TemplateRowActions template={t} docTypes={docTypes} />
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      {tplOpen && <TemplateModal docTypes={docTypes} onClose={() => setTplOpen(false)} />}
      {typesOpen && <LetterTypesModal stage="joining" onClose={() => setTypesOpen(false)} />}

      {formatOpen && <DocumentFormatModal onClose={() => setFormatOpen(false)} />}
      {varsFor && employee && (
        <DocumentComposer
          employee={employee}
          templates={templates}
          initialTemplateId={varsFor.id}
          seed={seededValuesFor(varsFor)}
          labels={VARIABLE_LABELS}
          docTypes={docTypes}
          canAttach
          onClose={() => setVarsFor(null)}
        />
      )}
    </div>
  )
}
