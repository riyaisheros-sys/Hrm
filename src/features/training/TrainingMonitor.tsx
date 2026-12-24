import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import {
  isOverdue,
  COMPLETION_LABEL,
  completionOf,
  isAcknowledged,
  useTrainingMonitor,
  useTrainingTopics,
  type Completion,
  type MonitorRow,
  type TrainingModule,
} from './hooks'
import { AckBadge, AssignmentDetailModal, CompletionBadge } from './TrainingParts'
import { useSlipNames } from '@/features/salary/hooks'
import { exportExcel } from '@/features/reports/export'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Table, Tbody, Td, Th, Thead } from '@/components/ui/Table'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime } from '@/lib/format'

type StatusFilter = 'all' | Completion | 'overdue' | 'ack_pending'

const ackRequired = (r: MonitorRow) => r.module?.requires_ack !== false
const ackPending = (r: MonitorRow) =>
  ackRequired(r) && completionOf(r) === 'completed' && !isAcknowledged(r)

/** Every assignment: history, learning outcome and assessment, with filters and Excel. */
export function TrainingMonitor({
  modules,
  categoryLabel,
}: {
  modules: TrainingModule[]
  categoryLabel: (code: string | null | undefined) => string
}) {
  const { data: rows = [], isLoading } = useTrainingMonitor()
  const { data: names } = useSlipNames()
  const [moduleId, setModuleId] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (moduleId && r.module_id !== moduleId) return false
      if (category && r.module?.category !== category) return false
      if (status === 'overdue' && !isOverdue(r)) return false
      if (status === 'ack_pending' && !ackPending(r)) return false
      if (
        (status === 'not_started' || status === 'in_progress' || status === 'completed') &&
        completionOf(r) !== status
      )
        return false
      if (q) {
        const hay =
          `${r.assignee?.full_name ?? ''} ${r.assignee?.email ?? ''} ${r.assignee?.employee_code ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, moduleId, category, status, search])

  const stats = useMemo(() => {
    const scored = filtered.filter((r) => r.assessment_score != null)
    return {
      total: filtered.length,
      completed: filtered.filter((r) => completionOf(r) === 'completed').length,
      inProgress: filtered.filter((r) => completionOf(r) === 'in_progress').length,
      notStarted: filtered.filter((r) => completionOf(r) === 'not_started').length,
      overdue: filtered.filter(isOverdue).length,
      ackPending: filtered.filter(ackPending).length,
      certificates: filtered.filter((r) => r.certificate_path || r.certificate_issued).length,
      avgScore: scored.length
        ? Math.round(
            (scored.reduce((sum, r) => sum + Number(r.assessment_score), 0) / scored.length) * 10,
          ) / 10
        : null,
    }
  }, [filtered])

  const usedCategories = [...new Set(modules.map((m) => m.category).filter(Boolean))] as string[]
  const open = rows.find((r) => r.id === openId) ?? null

  return (
    <div className="space-y-4" data-testid="training-monitor">
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
        data-testid="training-stats"
      >
        {(
          [
            ['Assigned', stats.total, ''],
            ['Completed', stats.completed, 'text-emerald-700'],
            ['In progress', stats.inProgress, 'text-blue-700'],
            ['Not started', stats.notStarted, ''],
            ['Overdue', stats.overdue, 'text-red-700'],
            ['Ack pending', stats.ackPending, 'text-amber-700'],
            ['Certificates', stats.certificates, ''],
            ['Avg score', stats.avgScore ?? '—', ''],
          ] as const
        ).map(([label, value, tone]) => (
          <Card key={label}>
            <CardBody className="px-3 py-2">
              <p className="text-xs text-slate-500">{label}</p>
              <p className={cn('text-lg font-semibold text-slate-900', tone)}>{value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Select
          className="w-52"
          data-testid="monitor-module"
          value={moduleId}
          onChange={(e) => setModuleId(e.target.value)}
        >
          <option value="">All trainings</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </Select>
        {usedCategories.length > 0 && (
          <Select
            className="w-40"
            data-testid="monitor-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {usedCategories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </Select>
        )}
        <Select
          className="w-40"
          data-testid="monitor-status"
          value={status}
          onChange={(e) => setStatus(e.target.value as StatusFilter)}
        >
          <option value="all">All statuses</option>
          <option value="not_started">Not started</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
          <option value="overdue">Overdue</option>
          <option value="ack_pending">Ack pending</option>
        </Select>
        <Input
          className="w-52"
          placeholder="Employee name, email or code"
          data-testid="monitor-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button
          variant="outline"
          className="ml-auto"
          data-testid="monitor-export"
          disabled={filtered.length === 0}
          onClick={() =>
            exportExcel(
              'training-history',
              [
                { key: 'employee', label: 'Employee' },
                { key: 'code', label: 'Code' },
                { key: 'training', label: 'Training' },
                { key: 'category', label: 'Category' },
                { key: 'type', label: 'Type' },
                { key: 'assigned', label: 'Assigned' },
                { key: 'due', label: 'Complete by' },
                { key: 'completion', label: 'Completion' },
                { key: 'completed', label: 'Completed at' },
                { key: 'ack', label: 'Acknowledged at' },
                { key: 'score', label: 'Score' },
                { key: 'result', label: 'Result' },
                { key: 'certificate', label: 'Certificate issued' },
                { key: 'certNo', label: 'Certificate no.' },
                { key: 'learning', label: 'Learning outcome' },
                { key: 'practical', label: 'Practical working' },
                { key: 'rating', label: 'Feedback rating' },
                { key: 'feedback', label: 'Feedback' },
              ],
              filtered.map((r) => ({
                employee: r.assignee?.full_name || r.assignee?.email || '',
                code: r.assignee?.employee_code ?? '',
                training: r.module?.title ?? '',
                category: r.module?.category ? categoryLabel(r.module.category) : '',
                type: r.module?.is_mandatory === false ? 'Optional' : 'Mandatory',
                assigned: formatDate(r.assigned_at),
                due: r.due_date ? formatDate(r.due_date) : '',
                completion: isOverdue(r) ? 'Overdue' : COMPLETION_LABEL[completionOf(r)],
                completed: r.completed_at ? formatDateTime(r.completed_at) : '',
                ack: r.acknowledged_at ? formatDateTime(r.acknowledged_at) : '',
                score: r.assessment_score ?? '',
                result: r.assessment_result ?? '',
                certificate: r.certificate_issued_at
                  ? formatDate(r.certificate_issued_at)
                  : r.certificate_issued
                    ? 'Yes'
                    : '',
                certNo: r.certificate_no ?? '',
                learning: r.learning_notes ?? '',
                practical: r.practical_work ?? '',
                rating: r.feedback_rating ?? '',
                feedback: r.feedback ?? '',
              })),
            )
          }
        >
          <Download className="size-4" /> Excel
        </Button>
      </div>

      <Card>
        <Table>
          <Thead>
            <tr>
              <Th>Employee</Th>
              <Th>Training</Th>
              <Th>Assigned</Th>
              <Th>Complete by</Th>
              <Th>Completion</Th>
              <Th>Acknowledgement</Th>
              <Th>Assessment</Th>
              <Th>Certificate</Th>
              <Th>Feedback</Th>
            </tr>
          </Thead>
          <Tbody>
            {filtered.length === 0 && (
              <tr>
                <Td colSpan={9} className="text-center text-sm text-slate-400">
                  {isLoading ? 'Loading…' : 'No training records match.'}
                </Td>
              </tr>
            )}
            {filtered.map((r) => (
              <tr
                key={r.id}
                data-testid="monitor-row"
                className="cursor-pointer hover:bg-slate-50"
                onClick={() => setOpenId(r.id)}
              >
                <Td>
                  <p className="font-medium text-slate-800">
                    {r.assignee?.full_name || r.assignee?.email || '—'}
                  </p>
                  {r.assignee?.employee_code && (
                    <p className="text-xs text-slate-400">{r.assignee.employee_code}</p>
                  )}
                </Td>
                <Td>
                  <p className="text-slate-800">{r.module?.title ?? '—'}</p>
                  <p className="text-xs text-slate-400">
                    {[
                      r.module?.category ? categoryLabel(r.module.category) : null,
                      r.module?.is_mandatory === false ? 'Optional' : 'Mandatory',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </Td>
                <Td className="text-xs whitespace-nowrap">{formatDate(r.assigned_at)}</Td>
                <Td
                  className={cn(
                    'text-xs whitespace-nowrap',
                    isOverdue(r) && 'font-medium text-red-600',
                  )}
                >
                  {r.due_date ? formatDate(r.due_date) : '—'}
                  {isOverdue(r) && ' · Overdue'}
                </Td>
                <Td>
                  <CompletionBadge assignment={r} />
                  {r.completed_at && (
                    <p className="mt-0.5 text-xs text-slate-400">{formatDate(r.completed_at)}</p>
                  )}
                </Td>
                <Td>
                  <AckBadge assignment={r} required={ackRequired(r)} />
                  {r.acknowledged_at && (
                    <p className="mt-0.5 text-xs text-slate-400">
                      {formatDateTime(r.acknowledged_at)}
                    </p>
                  )}
                </Td>
                <Td className="text-xs">
                  {r.assessment_score != null || r.assessment_result
                    ? [r.assessment_score, r.assessment_result]
                        .filter((v) => v != null && v !== '')
                        .join(' · ')
                    : r.module?.has_assessment
                      ? 'Pending'
                      : '—'}
                </Td>
                <Td className="text-xs whitespace-nowrap">
                  {r.certificate_issued_at
                    ? formatDate(r.certificate_issued_at)
                    : r.certificate_issued
                      ? 'Issued'
                      : '—'}
                </Td>
                <Td className="text-xs">
                  {r.feedback_rating ? `${r.feedback_rating}/5` : r.feedback ? 'Given' : '—'}
                </Td>
              </tr>
            ))}
          </Tbody>
        </Table>
      </Card>

      {open && (
        <MonitorDetail
          row={open}
          companyName={names?.company ?? ''}
          categoryLabel={categoryLabel}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

function MonitorDetail({
  row,
  companyName,
  categoryLabel,
  onClose,
}: {
  row: MonitorRow
  companyName: string
  categoryLabel: (code: string | null | undefined) => string
  onClose: () => void
}) {
  const { data: topics = [] } = useTrainingTopics(row.module_id)
  return (
    <AssignmentDetailModal
      assignment={row}
      module={row.module}
      topics={topics}
      companyName={companyName}
      categoryLabel={categoryLabel}
      onClose={onClose}
    />
  )
}
