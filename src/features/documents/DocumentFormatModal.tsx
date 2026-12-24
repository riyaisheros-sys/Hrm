import { useState } from 'react'
import { Eye } from 'lucide-react'
import { useDocumentFormat, useSaveDocumentFormat } from './formatHooks'
import { buildCompanyDocument, type DocumentFormat } from '@/lib/companyDocument'
import { formatDate } from '@/lib/format'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Textarea } from '@/components/ui/Textarea'
import { ImagePicker } from '@/components/ui/ImagePicker'

/** Company letter format: logo, letterhead, footer, signatory, signature and seal. */
export function DocumentFormatModal({ onClose }: { onClose: () => void }) {
  const { data } = useDocumentFormat()
  if (!data) return null
  return <FormatForm initial={data} supported={data.supported} onClose={onClose} />
}

function FormatForm({
  initial,
  supported,
  onClose,
}: {
  initial: DocumentFormat
  supported: boolean
  onClose: () => void
}) {
  const save = useSaveDocumentFormat()
  const toast = useToast()
  const [f, setF] = useState<DocumentFormat>({ ...initial })
  const set = (key: keyof DocumentFormat) => (value: string) =>
    setF((current) => ({ ...current, [key]: value }))

  function preview() {
    const doc = buildCompanyDocument(f, {
      title: 'Sample letter',
      date: formatDate(new Date().toISOString().slice(0, 10)),
      refNo: f.ref_prefix ? `${f.ref_prefix}/${new Date().getFullYear()}/001` : '',
      body: 'Dear Employee,\n\nThis is how letters and documents made from templates will look on the company format.\n\nRegards,',
    })
    window.open(URL.createObjectURL(doc.output('blob')), '_blank', 'noopener')
  }

  return (
    <Modal open onClose={onClose} title="Company document format" testid="document-format-modal">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(f, {
            onSuccess: () => {
              toast.success('Document format saved')
              onClose()
            },
            onError: (err) => toast.error('Save failed', (err as Error).message),
          })
        }}
      >
        {!supported && (
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            The database update for the document format is not applied yet.
          </p>
        )}
        <p className="text-xs text-slate-500">
          Used by every letter and document made from a template (joining, exit and Doc Vault).
        </p>
        <div>
          <Label htmlFor="df-company">Company name</Label>
          <Input
            id="df-company"
            data-testid="format-company"
            value={f.company_name}
            onChange={(e) => set('company_name')(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="df-letterhead">Letterhead (address, phone, email, GST …)</Label>
          <Textarea
            id="df-letterhead"
            rows={2}
            data-testid="format-letterhead"
            value={f.letterhead}
            onChange={(e) => set('letterhead')(e.target.value)}
          />
        </div>
        <ImagePicker
          id="format-logo"
          label="Logo"
          hint="PNG or JPG; shown at the top left"
          value={f.logo}
          maxW={600}
          maxH={320}
          onChange={set('logo')}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="df-signatory">Signatory name</Label>
            <Input
              id="df-signatory"
              data-testid="format-signatory-name"
              value={f.signatory_name}
              onChange={(e) => set('signatory_name')(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="df-signatory-title">Signatory title</Label>
            <Input
              id="df-signatory-title"
              data-testid="format-signatory-title"
              placeholder="Authorised signatory"
              value={f.signatory_title}
              onChange={(e) => set('signatory_title')(e.target.value)}
            />
          </div>
          <ImagePicker
            id="format-signature"
            label="Signature"
            hint="Signature image"
            value={f.signature_image}
            maxW={600}
            maxH={240}
            onChange={set('signature_image')}
          />
          <ImagePicker
            id="format-seal"
            label="Company seal"
            hint="Seal / stamp image"
            value={f.seal_image}
            maxW={400}
            maxH={400}
            onChange={set('seal_image')}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <div>
            <Label htmlFor="df-footer">Footer</Label>
            <Input
              id="df-footer"
              data-testid="format-footer"
              placeholder="Registered office, CIN, website …"
              value={f.footer}
              onChange={(e) => set('footer')(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="df-ref">Reference prefix</Label>
            <Input
              id="df-ref"
              data-testid="format-ref-prefix"
              placeholder="e.g. HR"
              maxLength={20}
              value={f.ref_prefix}
              onChange={(e) => set('ref_prefix')(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" data-testid="format-preview" onClick={preview}>
            <Eye className="size-4" /> Preview
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              data-testid="format-save"
              loading={save.isPending}
              disabled={!supported}
            >
              Save
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
