import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import {
  getPolicyAttachmentUrl,
  needsAck,
  parseAttachments,
  useAcknowledgePolicy,
  useAllVersions,
  useMyAcknowledgements,
  useMyPolicies,
} from './hooks'
import { moduleLabel } from './PolicyParts'
import { todayInTz } from '@/features/attendance/geo'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useToast } from '@/components/ui/toast-context'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card, CardBody } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'

async function openAttachment(path: string) {
  const url = await getPolicyAttachmentUrl(path)
  if (url) window.open(url, '_blank')
}

export function PolicyPage() {
  // Active, published policies that apply to me (department, sub-department,
  // designation or named).
  const { data: active = [] } = useMyPolicies()
  const { data: versions = [] } = useAllVersions()
  const { data: acks } = useMyAcknowledgements()
  const acknowledge = useAcknowledgePolicy()
  const toast = useToast()
  const [params] = useSearchParams()
  const focusId = params.get('policy')
  const today = todayInTz()
  // Opened from a notification or a module link: bring that policy into view.
  useEffect(() => {
    if (!focusId) return
    const el = document.querySelector(`[data-policy-id="${focusId}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [focusId, active.length])

  return (
    <div data-testid="policy-page">
      <PageHeader title="Policies" description="Read and acknowledge company policies." />
      {active.length === 0 ? (
        <EmptyState title="No published policies yet" testid="policy-empty" />
      ) : (
        <div className="space-y-4">
          {active.map((p) => {
            const current = versions.find(
              (v) => v.policy_id === p.id && v.version === p.current_version,
            )
            const acked = current ? acks?.has(current.id) : false
            const ackAt = current ? acks?.get(current.id) : null
            const upcoming = !!p.effective_date && p.effective_date > today
            return (
              <Card
                key={p.id}
                data-testid={`policy-card-${p.category}`}
                data-policy-id={p.id}
                className={cn(focusId === p.id && 'ring-brand-400 ring-2')}
              >
                <CardBody>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-slate-900">{p.title}</h3>
                        <Badge tone="slate">{p.category}</Badge>
                        <Badge tone="brand">v{p.current_version}</Badge>
                        {p.effective_date && (
                          <Badge tone={upcoming ? 'amber' : 'slate'}>
                            {upcoming ? 'Effective from' : 'Effective'}{' '}
                            {formatDate(p.effective_date)}
                          </Badge>
                        )}
                        {p.module && <Badge tone="slate">{moduleLabel(p.module)}</Badge>}
                      </div>
                      <p className="mt-2 text-sm whitespace-pre-wrap text-slate-600">
                        {current?.content}
                      </p>
                      {parseAttachments(p.attachments).length > 0 && (
                        <div
                          className="mt-3 flex flex-wrap gap-2"
                          data-testid={`policy-attachments-${p.category}`}
                        >
                          {parseAttachments(p.attachments).map((a) => (
                            <button
                              key={a.path}
                              type="button"
                              data-testid="policy-attachment-download"
                              className="hover:text-brand-600 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                              onClick={() => openAttachment(a.path)}
                            >
                              <Download className="size-3.5" /> {a.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {acked ? (
                      <div className="shrink-0 text-right">
                        <Badge tone="green" data-testid={`policy-acked-${p.category}`}>
                          Acknowledged
                        </Badge>
                        {ackAt && (
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {formatDateTime(ackAt)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant={needsAck(p) ? 'primary' : 'outline'}
                        title={
                          needsAck(p) ? undefined : 'Acknowledgement is optional for this policy'
                        }
                        data-testid={`acknowledge-${p.category}`}
                        loading={acknowledge.isPending}
                        onClick={() =>
                          current &&
                          acknowledge.mutate(current.id, {
                            onSuccess: () => toast.success('Acknowledged'),
                          })
                        }
                      >
                        {needsAck(p) ? 'Acknowledge' : 'Acknowledge (optional)'}
                      </Button>
                    )}
                  </div>
                </CardBody>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
