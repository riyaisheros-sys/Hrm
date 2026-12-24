import { useMemo, useState } from 'react'
import { ArrowLeft, Download, Eye, Paperclip, Settings2 } from 'lucide-react'
import { useAttachGeneratedDocument } from './hooks'
import { useDocumentFormat } from './formatHooks'
import { DocumentFormatModal } from './DocumentFormatModal'
import {
  buildCompanyDocument,
  companyDocumentFile,
  fillTemplate,
  templateVariables,
} from '@/lib/companyDocument'
import { formatDate } from '@/lib/format'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'

export interface ComposerTemplate {
  id: string
  doc_type: string
  title: string
  body: string
}

/** Text to open straight in the editor (an existing document or a ready letter). */
export interface ComposerStart {
  title: string
  body: string
  docType: string
  refNo?: string | null
  templateId?: string | null
  /** Editing a document already in the Doc Vault (attaching saves the next version). */
  existing?: boolean
}

const humanize = (v: string) => v.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/**
 * Make a document on the company format: pick a template, fill its details,
 * edit the full text, then preview, download or attach it to the employee's
 * Doc Vault (attaching again saves the next version).
 */
export function DocumentComposer({
  employee,
  templates,
  initialTemplateId,
  seed,
  labels,
  docTypes,
  start,
  canAttach,
  onAttached,
  onClose,
}: {
  employee: { id: string; full_name: string | null } | null
  templates: ComposerTemplate[]
  initialTemplateId?: string | null
  seed: Record<string, string>
  /** Friendly names for template variables. */
  labels?: Record<string, string>
  docTypes: { code: string; name: string }[]
  start?: ComposerStart
  canAttach: boolean
  onAttached?: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const { data: format } = useDocumentFormat()
  const attach = useAttachGeneratedDocument()
  const [formatOpen, setFormatOpen] = useState(false)
  const [stage, setStage] = useState<'details' | 'edit'>(start ? 'edit' : 'details')
  const [templateId, setTemplateId] = useState(
    start?.templateId ?? initialTemplateId ?? templates[0]?.id ?? '',
  )
  const template = templates.find((t) => t.id === templateId) ?? null
  const variables = useMemo(() => (template ? templateVariables(template.body) : []), [template])
  const [values, setValues] = useState<Record<string, string>>({ ...seed })
  const [title, setTitle] = useState(start?.title ?? '')
  const [body, setBody] = useState(start?.body ?? '')
  const [docType, setDocType] = useState(start?.docType ?? template?.doc_type ?? '')
  const [refNo, setRefNo] = useState(start?.refNo ?? '')
  const [date, setDate] = useState(formatDate(new Date().toISOString().slice(0, 10)))
  const leftovers = templateVariables(body)
  const typeOptions = useMemo(() => {
    const list = [...docTypes]
    if (docType && !list.some((d) => d.code === docType))
      list.push({ code: docType, name: humanize(docType) })
    return list
  }, [docTypes, docType])

  function continueToEdit() {
    const t = template
    setTitle(t?.title ?? title)
    setBody(t ? fillTemplate(t.body, values) : body)
    setDocType(t?.doc_type ?? docType)
    if (!refNo && format?.ref_prefix)
      setRefNo(
        `${format.ref_prefix}/${new Date().getFullYear()}/${String(Math.floor(Math.random() * 9000) + 1000)}`,
      )
    setStage('edit')
  }

  const input = { title, body, date, refNo }
  const fileName = `${title || 'document'}-${employee?.full_name ?? ''}`

  function preview() {
    if (!format) return
    const url = URL.createObjectURL(buildCompanyDocument(format, input).output('blob'))
    window.open(url, '_blank', 'noopener')
  }

  function download() {
    if (!format) return
    const file = companyDocumentFile(format, input, fileName)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  }

  function attachToVault() {
    if (!format || !employee) return
    if (!docType) {
      toast.error('Pick a document type')
      return
    }
    attach.mutate(
      {
        employeeId: employee.id,
        docType,
        title,
        file: companyDocumentFile(format, input, fileName),
        content: body,
        templateId: template?.id ?? start?.templateId ?? null,
        refNo,
      },
      {
        onSuccess: () => {
          toast.success('Attached to Doc Vault', `${employee.full_name ?? 'Employee'} · ${title}`)
          onAttached?.()
          onClose()
        },
        onError: (err) => toast.error('Could not attach', (err as Error).message),
      },
    )
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="wide"
        title={`${start?.existing ? 'Edit document' : 'Create document'}${employee?.full_name ? ` · ${employee.full_name}` : ''}`}
        testid="document-composer"
      >
        {stage === 'details' ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="dc-template">Template</Label>
                <Select
                  id="dc-template"
                  data-testid="composer-template"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} (
                      {typeOptions.find((d) => d.code === t.doc_type)?.name ?? humanize(t.doc_type)}
                      )
                    </option>
                  ))}
                  <option value="">Blank document</option>
                </Select>
              </div>
            </div>
            {variables.length > 0 ? (
              <div>
                <p className="mb-2 text-xs text-slate-500">
                  Details filled into the template (taken from the employee record where known).
                </p>
                <div className="grid gap-2 sm:grid-cols-3" data-testid="composer-variables">
                  {variables.map((v) => (
                    <div key={v}>
                      <Label htmlFor={`dc-var-${v}`}>{labels?.[v] ?? humanize(v)}</Label>
                      <Input
                        id={`dc-var-${v}`}
                        data-testid={`composer-var-${v}`}
                        value={values[v] ?? ''}
                        onChange={(e) => setValues((cur) => ({ ...cur, [v]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {template
                  ? 'This template has no details to fill.'
                  : 'Write the document yourself on the next step.'}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" data-testid="composer-continue" onClick={continueToEdit}>
                Continue to edit
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px_160px_130px]">
              <div>
                <Label htmlFor="dc-title">Title</Label>
                <Input
                  id="dc-title"
                  data-testid="composer-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="dc-type">Document type</Label>
                <Select
                  id="dc-type"
                  data-testid="composer-doc-type"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                >
                  <option value="">— Select —</option>
                  {typeOptions.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="dc-ref">Reference no.</Label>
                <Input
                  id="dc-ref"
                  data-testid="composer-ref"
                  value={refNo}
                  onChange={(e) => setRefNo(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="dc-date">Date</Label>
                <Input
                  id="dc-date"
                  data-testid="composer-date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="dc-body">Text</Label>
              <Textarea
                id="dc-body"
                rows={16}
                className="font-mono text-sm"
                data-testid="composer-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <p className="mt-1 text-xs text-slate-500">
                Leave a blank line between paragraphs. The company letterhead, signatory and footer
                are added automatically.
              </p>
              {leftovers.length > 0 && (
                <p className="mt-1 text-xs text-amber-700" data-testid="composer-leftovers">
                  Still to fill: {leftovers.map((v) => `{{${v}}}`).join(', ')}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex gap-2">
                {!start && (
                  <Button type="button" variant="ghost" onClick={() => setStage('details')}>
                    <ArrowLeft className="size-4" /> Back
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  data-testid="composer-format"
                  onClick={() => setFormatOpen(true)}
                >
                  <Settings2 className="size-4" /> Company format
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  data-testid="composer-preview"
                  disabled={!format || !body.trim()}
                  onClick={preview}
                >
                  <Eye className="size-4" /> Preview
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="composer-download"
                  disabled={!format || !body.trim()}
                  onClick={download}
                >
                  <Download className="size-4" /> Download PDF
                </Button>
                {employee && canAttach && (
                  <Button
                    type="button"
                    data-testid="composer-attach"
                    disabled={!format || !body.trim() || !title.trim()}
                    loading={attach.isPending}
                    onClick={attachToVault}
                  >
                    <Paperclip className="size-4" />{' '}
                    {start?.existing ? 'Save new version' : 'Attach to Doc Vault'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
      {formatOpen && <DocumentFormatModal onClose={() => setFormatOpen(false)} />}
    </>
  )
}
