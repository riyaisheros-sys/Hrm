import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type MasterKind =
  | 'task_categories'
  | 'appraisal_types'
  | 'document_types'
  | 'policy_categories'
  | 'helpdesk_categories'
  | 'leave_types'
  | 'recognition_awards'
  | 'announcement_categories'
  | 'visit_purposes'
  | 'asset_types'
  | 'workflow_entity_types'
  | 'expense_categories'
  | 'exit_statuses'
  | 'training_categories'
  | 'recruitment_sources'
  | 'asset_conditions'

/** Masters whose rows also carry a stable `code` (what modules store). */
const CODED: MasterKind[] = [
  'document_types',
  'recognition_awards',
  'announcement_categories',
  'visit_purposes',
  'asset_types',
  'workflow_entity_types',
  'expense_categories',
  'exit_statuses',
  'training_categories',
  'recruitment_sources',
  'asset_conditions',
]

// Every master shares one row shape (id, name, code?, is_active, sort_order).
// The newer master tables are not in the generated types yet, so all masters
// go through one typed handle.
const masterTable = (kind: MasterKind) => supabase.from(kind as 'task_categories')

export interface MasterItem {
  id: string
  name: string
  code?: string
  is_active: boolean
  sort_order: number
}

export function useMasterItems(kind: MasterKind) {
  return useQuery({
    queryKey: ['central-master', kind],
    queryFn: async () => {
      const columns = CODED.includes(kind)
        ? 'id,name,code,is_active,sort_order'
        : 'id,name,is_active,sort_order'
      const { data, error } = await masterTable(kind)
        .select(columns)
        .order('sort_order')
        .order('name')
      if (error) throw error
      return (data ?? []) as unknown as MasterItem[]
    },
  })
}

function codeFor(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

export function useSaveMasterItem(kind: MasterKind) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: Partial<MasterItem> & { name: string }) => {
      if (!input.name.trim()) throw new Error('Name is required')
      const values: Record<string, unknown> = {
        name: input.name.trim(),
        is_active: input.is_active ?? true,
        sort_order: input.sort_order ?? 0,
      }
      // Coded masters: the code is fixed once created (modules store it), so
      // renaming an item keeps every existing record linked to it.
      if (CODED.includes(kind) && !input.id) values.code = input.code || codeFor(input.name)
      // leave_types has a NOT NULL slug (unique) — generate from the name on
      // create so the simple CRUD widget doesn't need a dedicated input.
      if (kind === 'leave_types' && !input.id) values.slug = codeFor(input.name)
      const { data, error } = input.id
        ? await masterTable(kind)
            .update(values as never)
            .eq('id', input.id)
            .select('id')
        : await masterTable(kind)
            .insert(values as never)
            .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change this master')
    },
    // Masters feed many screens (Doc Vault types, leave types, …) with their
    // own cached lists, so refresh everything.
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useDeleteMasterItem(kind: MasterKind) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await masterTable(kind).delete().eq('id', id).select('id')
      if (error) {
        if (error.code === '23503')
          throw new Error(
            'Records still use this item, so it cannot be deleted. Turn it off instead.',
          )
        throw error
      }
      if (!data?.length) throw new Error('Not allowed to delete this master')
    },
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useReorderMasterItems(kind: MasterKind) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (items: MasterItem[]) => {
      for (const [index, item] of items.entries()) {
        const { error } = await masterTable(kind)
          .update({ sort_order: index + 1 })
          .eq('id', item.id)
        if (error) throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['central-master', kind] }),
  })
}

export function useMasterAudit() {
  return useQuery({
    queryKey: ['master-audit'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('master_audit_log')
        .select('*, changer:profiles!master_audit_log_changed_by_fkey(full_name,email)')
        .order('changed_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data as unknown as Array<{
        id: number
        record_id: string
        master_type: string
        action: string
        changed_at: string
        old_value: Record<string, unknown> | null
        new_value: Record<string, unknown> | null
        changer: { full_name: string | null; email: string } | null
      }>
    },
  })
}
