import { useState } from 'react'
import { useSavePayDetails, type PayDetails } from './hooks'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'

const FIELDS = [
  { key: 'date_of_joining', label: 'Date of joining', type: 'date' },
  { key: 'pan', label: 'PAN', upper: true, pattern: '[A-Z]{5}[0-9]{4}[A-Z]', title: 'Like ABCDE1234F' },
  { key: 'uan', label: 'UAN', pattern: '[0-9]{12}', title: '12 digits' },
  { key: 'pf_no', label: 'PF number', max: 40 },
  { key: 'esi_no', label: 'ESI number', max: 40 },
  { key: 'bank_name', label: 'Bank name', max: 80 },
  { key: 'bank_account', label: 'Bank account number', pattern: '[0-9A-Za-z]{4,34}', title: 'Letters and digits only' },
  { key: 'ifsc', label: 'IFSC', upper: true, pattern: '[A-Z]{4}0[A-Z0-9]{6}', title: 'Like HDFC0001234' },
] as const

/** Details printed in the slip's employee block. Kept private to payroll. */
export function PayDetailsModal({
  userId,
  name,
  details,
  onClose,
}: {
  userId: string
  name: string
  details: PayDetails | null
  onClose: () => void
}) {
  const save = useSavePayDetails()
  const toast = useToast()
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, details?.[f.key] ?? ''])),
  )
  return (
    <Modal open onClose={onClose} title={`Bank & ID details · ${name}`} testid="pay-details-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const values = Object.fromEntries(
            FIELDS.map((f) => [f.key, form[f.key].trim() || null]),
          ) as unknown as Omit<PayDetails, 'user_id'>
          save.mutate(
            { user_id: userId, ...values },
            {
              onSuccess: () => {
                toast.success('Details saved')
                onClose()
              },
              onError: (err) => toast.error('Could not save', (err as Error).message),
            },
          )
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <Label htmlFor={`pd-${f.key}`}>{f.label}</Label>
              <Input
                id={`pd-${f.key}`}
                data-testid={`pay-${f.key}`}
                type={'type' in f ? f.type : 'text'}
                autoComplete="off"
                pattern={'pattern' in f ? f.pattern : undefined}
                title={'title' in f ? f.title : undefined}
                maxLength={'max' in f ? f.max : undefined}
                value={form[f.key]}
                onChange={(e) =>
                  setForm((v) => ({
                    ...v,
                    [f.key]: 'upper' in f ? e.target.value.toUpperCase() : e.target.value,
                  }))
                }
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-pay-details" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
