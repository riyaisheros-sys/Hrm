import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/toast-context'
import { useProfile } from '@/features/rbac/profile-context'
import { useMasterItems, useSaveMasterItem, type MasterItem } from './hooks'

type Kind = 'asset_conditions' | 'recruitment_sources'

export function ModuleMasterButton({ kind }: { kind: Kind }) {
  const { hasPermission } = useProfile()
  const [open, setOpen] = useState(false)
  const assets = kind === 'asset_conditions'
  const title = assets ? 'Condition Master' : 'Source Master'
  if (
    !hasPermission('users.manage') &&
    !hasPermission(assets ? 'assets.manage' : 'recruitment.manage')
  )
    return null
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {title}
      </Button>
      {open && (
        <Modal open title={title} onClose={() => setOpen(false)}>
          <MasterEditor kind={kind} />
        </Modal>
      )}
    </>
  )
}

function MasterEditor({ kind }: { kind: Kind }) {
  const { data: items = [], isLoading, error } = useMasterItems(kind)
  const save = useSaveMasterItem(kind)
  const toast = useToast()
  const [editing, setEditing] = useState<MasterItem | null>(null)
  const [name, setName] = useState('')
  function select(item: MasterItem | null) {
    setEditing(item)
    setName(item?.name ?? '')
  }
  if (error)
    return <p role="alert">Cannot load this master. Check database updates and permissions.</p>
  if (isLoading) return <p>Loading…</p>
  return (
    <>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            items.some(
              (i) => i.id !== editing?.id && i.name.toLowerCase() === name.trim().toLowerCase(),
            )
          )
            return toast.error('This name already exists')
          save.mutate(
            { ...editing, name, sort_order: editing?.sort_order ?? items.length + 1 },
            {
              onSuccess: () => {
                select(null)
                toast.success(editing ? 'Changes saved' : 'Added')
              },
              onError: (err) => toast.error('Could not save', err.message),
            },
          )
        }}
      >
        <Input
          aria-label="Name"
          className="min-w-32 flex-1"
          placeholder="Name"
          required
          disabled={save.isPending}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={!name.trim()} loading={save.isPending}>
          {editing ? 'Save' : 'Add'}
        </Button>
        {editing && (
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={() => select(null)}
          >
            Cancel
          </Button>
        )}
      </form>
      <ul className="mt-4 divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              {i.name}
              {!i.is_active && ' (inactive)'}
            </span>
            <Button
              size="sm"
              variant="outline"
              aria-label={'Edit ' + i.name}
              disabled={save.isPending}
              onClick={() => select(i)}
            >
              Edit
            </Button>
          </li>
        ))}
      </ul>
    </>
  )
}
