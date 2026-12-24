import { useState } from 'react'
import { Eye } from 'lucide-react'
import { useSavePayslipTemplate, type PayslipTemplate } from './hooks'
import { payslipSettings, PAYSLIP_FIELDS, PAYSLIP_SECTIONS } from './payslipData'
import { DEFAULT_BODY, type PayslipInput } from './payslipPdf'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Textarea } from '@/components/ui/Textarea'
import { FileInput } from '@/components/ui/FileInput'

/** Shrinks a picked logo so it can be stored with the template. */
async function logoDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, 480 / bitmap.width, 240 / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * k))
  canvas.height = Math.max(1, Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** Shrinks a picked signature or seal; transparent PNG keeps a clean look on the slip. */
async function artDataUrl(file: File, maxW: number, maxH: number): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, maxW / bitmap.width, maxH / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * k))
  canvas.height = Math.max(1, Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

function ArtPicker({
  id,
  label,
  hint,
  value,
  maxW,
  maxH,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  maxW: number
  maxH: number
  onChange: (dataUrl: string) => void
}) {
  const toast = useToast()
  const [files, setFiles] = useState<File[]>([])
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <FileInput
        id={id}
        testid={id}
        accept="image/png,image/jpeg,image/webp"
        files={files}
        hint={hint}
        onChange={(picked) => {
          setFiles(picked)
          if (picked[0])
            artDataUrl(picked[0], maxW, maxH)
              .then(onChange)
              .catch(() => {
                setFiles([])
                toast.error('That file is not an image')
              })
        }}
      />
      {value && (
        <div className="mt-2 flex items-center gap-3">
          <img
            src={value}
            alt={label}
            className="max-h-14 max-w-40 rounded border border-slate-200 bg-white object-contain p-1"
          />
          <button
            type="button"
            className="text-xs text-red-600 hover:underline"
            onClick={() => {
              onChange('')
              setFiles([])
            }}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  )
}

/** Edit the salary slip's format: company block, logo, fields, sections. */
export function PayslipTemplateModal({
  existing,
  supportsSettings,
  companyName,
  onPreview,
  onClose,
}: {
  existing: PayslipTemplate | null
  supportsSettings: boolean
  companyName: string
  onPreview?: (template: PayslipInput['template']) => void
  onClose: () => void
}) {
  const save = useSavePayslipTemplate()
  const toast = useToast()
  const [name, setName] = useState(existing?.name ?? '')
  const [letterhead, setLetterhead] = useState(existing?.letterhead ?? '')
  const [logoUrl, setLogoUrl] = useState(existing?.logo_url ?? '')
  const [files, setFiles] = useState<File[]>([])
  const [footer, setFooter] = useState(existing?.footer ?? '')
  const initialBody = existing?.body_template?.trim() ?? ''
  const [body, setBody] = useState(initialBody === DEFAULT_BODY ? '' : initialBody)
  const [cfg, setCfg] = useState(() =>
    payslipSettings((existing as { settings?: unknown } | null)?.settings, companyName),
  )
  const [isDefault, setIsDefault] = useState(existing ? existing.is_default : true)
  const values = {
    letterhead,
    logo_url: logoUrl || null,
    body_template: body.trim() || DEFAULT_BODY,
    footer: footer || null,
    ...(supportsSettings ? { settings: cfg } : {}),
  }
  const toggle = (group: 'fields' | 'sections', key: string, on: boolean) =>
    setCfg((c) => ({ ...c, [group]: { ...c[group], [key]: on } }))
  const checks = (group: 'fields' | 'sections', list: ReadonlyArray<readonly [string, string]>) => (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
      {list.map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="accent-brand-600"
            data-testid={`slip-${group}-${key}`}
            checked={(cfg[group] as Record<string, boolean>)[key]}
            onChange={(e) => toggle(group, key, e.target.checked)}
          />
          {label}
        </label>
      ))}
    </div>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? 'Edit salary slip format' : 'New salary slip format'}
      testid="payslip-template-modal"
      size="wide"
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate({ id: existing?.id, name, is_default: isDefault, ...values } as never, {
            onSuccess: () => {
              toast.success('Salary slip format saved')
              onClose()
            },
            onError: (error) => toast.error('Save failed', (error as Error).message),
          })
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="pt-name">Format name</Label>
            <Input
              id="pt-name"
              data-testid="payslip-template-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          {supportsSettings && (
            <div>
              <Label htmlFor="pt-company">Company name</Label>
              <Input
                id="pt-company"
                data-testid="slip-company"
                value={cfg.company_name}
                onChange={(e) => setCfg({ ...cfg, company_name: e.target.value })}
              />
            </div>
          )}
          <div>
            <Label htmlFor="pt-letterhead">Line under the company name</Label>
            <Input
              id="pt-letterhead"
              value={letterhead}
              onChange={(e) => setLetterhead(e.target.value)}
            />
          </div>
          {supportsSettings && (
            <div>
              <Label htmlFor="pt-accent">Colour</Label>
              <input
                id="pt-accent"
                type="color"
                className="h-9 w-16 cursor-pointer rounded border border-slate-300"
                value={cfg.accent}
                onChange={(e) => setCfg({ ...cfg, accent: e.target.value })}
              />
            </div>
          )}
        </div>
        {supportsSettings && (
          <div>
            <Label htmlFor="pt-address">Company address</Label>
            <Textarea
              id="pt-address"
              data-testid="slip-address"
              rows={2}
              value={cfg.company_address}
              onChange={(e) => setCfg({ ...cfg, company_address: e.target.value })}
            />
          </div>
        )}
        <div>
          <Label htmlFor="pt-logo">Logo</Label>
          <FileInput
            id="pt-logo"
            testid="slip-logo"
            accept="image/png,image/jpeg,image/webp"
            files={files}
            onChange={(picked) => {
              setFiles(picked)
              if (picked[0])
                logoDataUrl(picked[0])
                  .then(setLogoUrl)
                  .catch(() => {
                    setFiles([])
                    toast.error('That file is not an image')
                  })
            }}
          />
          {logoUrl && (
            <div className="mt-2 flex items-center gap-3">
              <img src={logoUrl} alt="Logo" className="max-h-12 max-w-40 object-contain" />
              <button
                type="button"
                className="text-xs text-red-600 hover:underline"
                onClick={() => {
                  setLogoUrl('')
                  setFiles([])
                }}
              >
                Remove logo
              </button>
            </div>
          )}
        </div>
        {supportsSettings && (
          <>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                Employee details on the slip
              </p>
              {checks('fields', PAYSLIP_FIELDS)}
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Sections</p>
              {checks('sections', PAYSLIP_SECTIONS)}
            </div>
            <div
              className="space-y-3 rounded-lg border border-slate-200 p-3"
              data-testid="slip-signature-block"
            >
              <div>
                <p className="text-sm font-medium text-slate-700">Digital signature and seal</p>
                <p className="text-xs text-slate-500">
                  Printed at the bottom of every slip when “Signature block” is ticked above. Use a
                  PNG with a transparent background for the cleanest result.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <ArtPicker
                  id="slip-signature-image"
                  label="Signature image"
                  hint="Scan or photo of the signature"
                  value={cfg.signature_image}
                  maxW={600}
                  maxH={240}
                  onChange={(v) =>
                    setCfg((c) => ({
                      ...c,
                      signature_image: v,
                      sections: v ? { ...c.sections, signature: true } : c.sections,
                    }))
                  }
                />
                <ArtPicker
                  id="slip-seal-image"
                  label="Company seal / stamp"
                  hint="Round or square stamp image"
                  value={cfg.seal_image}
                  maxW={400}
                  maxH={400}
                  onChange={(v) =>
                    setCfg((c) => ({
                      ...c,
                      seal_image: v,
                      sections: v ? { ...c.sections, signature: true } : c.sections,
                    }))
                  }
                />
                <div>
                  <Label htmlFor="slip-signatory-name">Signatory name</Label>
                  <Input
                    id="slip-signatory-name"
                    data-testid="slip-signatory-name"
                    value={cfg.signatory_name}
                    onChange={(e) => setCfg({ ...cfg, signatory_name: e.target.value })}
                    placeholder="e.g. Sunil Khubchandani"
                  />
                </div>
                <div>
                  <Label htmlFor="slip-signatory-title">Signatory title</Label>
                  <Input
                    id="slip-signatory-title"
                    value={cfg.signatory_title}
                    onChange={(e) => setCfg({ ...cfg, signatory_title: e.target.value })}
                    placeholder="Authorised signatory"
                  />
                </div>
              </div>
            </div>
          </>
        )}
        <div>
          <Label htmlFor="pt-body">Extra note on the slip (optional)</Label>
          <Textarea
            id="pt-body"
            data-testid="slip-body"
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">
            {'You can use {{month}}, {{gross}}, {{net}}, {{earnings}} and {{deductions}}.'}
          </p>
        </div>
        <div>
          <Label htmlFor="pt-footer">Footer</Label>
          <Input id="pt-footer" value={footer} onChange={(e) => setFooter(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            data-testid="payslip-template-default"
            checked={isDefault}
            disabled={!!existing?.is_default}
            onChange={(e) => setIsDefault(e.target.checked)}
          />
          Use as the default format
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          {onPreview && (
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              data-testid="slip-preview"
              onClick={() => onPreview(values)}
            >
              <Eye className="size-4" /> Preview
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-payslip-template" loading={save.isPending}>
            Save format
          </Button>
        </div>
      </form>
    </Modal>
  )
}
