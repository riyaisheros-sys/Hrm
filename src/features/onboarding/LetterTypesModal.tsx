import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/toast-context'
import { useLetterTypes, useSaveLetterType, type LetterStage } from './hooks'

/** Add, rename and switch off the document types offered for joining or exit letters. */
export function LetterTypesModal({ stage, onClose }: { stage: LetterStage; onClose: () => void }) {
  const { data } = useLetterTypes(stage)
  const save = useSaveLetterType()
  const toast = useToast()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const types = data?.types ?? []
  const label = stage === 'exit' ? 'exit letter' : 'joining letter'
  const fail = (e: unknown) => toast.error('Save failed', (e as Error).message)

  return (
    <Modal open onClose={onClose} title={`Document types: ${label}s`} testid="letter-types-modal">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          These are the document types you can pick for a {label} template. They are also listed in
          Masters → Document Types and in Doc Vault.
        </p>
        <ul className="space-y-1">
          {types.map((t) => (
            <li
              key={t.code}
              data-testid="letter-type-row"
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm"
            >
              {editing?.id === t.id ? (
                <form
                  className="flex flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const next = editing?.name ?? ''
                    save.mutate(
                      { id: t.id, name: next, stage, is_active: t.is_active },
                      {
                        onSuccess: () => {
                          toast.success('Document type renamed')
                          setEditing(null)
                        },
                        onError: fail,
                      },
                    )
                  }}
                >
                  <Input
                    autoFocus
                    aria-label={`New name for ${t.name}`}
                    value={editing?.name ?? ''}
                    onChange={(e) => setEditing({ id: t.id!, name: e.target.value })}
                    className="h-8"
                  />
                  <Button size="sm" type="submit" loading={save.isPending}>
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <span className="flex items-center gap-2">
                    <span
                      className={t.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}
                    >
                      {t.name}
                    </span>
                    {!t.is_active && <Badge tone="slate">off</Badge>}
                  </span>
                  {t.id && (
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        className="hover:text-brand-700 text-xs text-slate-500"
                        onClick={() =>
                          save.mutate(
                            { id: t.id, name: t.name, stage, is_active: !t.is_active },
                            { onError: fail },
                          )
                        }
                      >
                        {t.is_active ? 'Turn off' : 'Turn on'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Rename ${t.name}`}
                        className="hover:text-brand-600 text-slate-400"
                        onClick={() => setEditing({ id: t.id!, name: t.name })}
                      >
                        <Pencil className="size-4" />
                      </button>
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(
              { name, stage },
              {
                onSuccess: () => {
                  toast.success('Document type added')
                  setName('')
                },
                onError: fail,
              },
            )
          }}
        >
          <Input
            data-testid="new-letter-type-name"
            placeholder={stage === 'exit' ? 'e.g. Full and final letter' : 'e.g. Induction letter'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Button type="submit" data-testid="add-letter-type" loading={save.isPending && !editing}>
            Add
          </Button>
        </form>
      </div>
    </Modal>
  )
}
