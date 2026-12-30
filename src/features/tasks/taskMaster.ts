import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import type { TaskNature } from './hooks'
import type { TaskSyncResult } from './syncSummary'

export type { TaskSyncResult }

/**
 * Task master (Centralized Masters): Task type → task group → task → users.
 *
 * - A task group carries a task type (`nature`); null = not set yet, shown
 *   under both types.
 * - Task templates are the tasks defined under a group, each with its own
 *   type. A template with no users is for everyone (offered in the New task
 *   form only); otherwise it is for the users named.
 * - Client, 30 Dec: saving a template with people ticked puts a task in each
 *   of their Tasks lists (`sync_task_template`, one task per person, linked by
 *   tasks.template_id). Unticking, deactivating or deleting removes only copies
 *   nobody has touched yet.
 */

export interface TaskTemplate {
  id: string
  category_id: string
  title: string
  description: string | null
  /** New or routine (before the sync update: the group's type, else new). */
  nature: TaskNature
  sort_order: number
  is_active: boolean
  /** Who the task is for; empty = everyone. */
  userIds: string[]
}

export interface TaskTemplates {
  /** False until the task master database update is applied. */
  supported: boolean
  /** False until the update that puts master tasks into Tasks is applied. */
  syncs: boolean
  templates: TaskTemplate[]
}

const MISSING = new Set(['PGRST205', '42P01', 'PGRST200'])
const MISSING_COLUMN = new Set(['42703', 'PGRST204'])
const MISSING_FUNCTION = new Set(['PGRST202', '42883'])
const COLUMNS = 'id, category_id, title, description, sort_order, is_active'

export function useTaskTemplates() {
  return useQuery({
    queryKey: ['task-templates'],
    queryFn: async (): Promise<TaskTemplates> => {
      const load = (columns: string) =>
        supabase
          .from('task_templates')
          .select(`${columns}, users:task_template_users(user_id)`)
          .order('sort_order')
          .order('title')
      let syncs = true
      let { data, error } = await load(`${COLUMNS}, nature`)
      // Before the sync update there is no nature column: fall back.
      if (error && MISSING_COLUMN.has(error.code)) {
        syncs = false
        ;({ data, error } = await load(COLUMNS))
      }
      if (error) {
        if (MISSING.has(error.code)) return { supported: false, syncs: false, templates: [] }
        throw error
      }
      const rows = (data ?? []) as unknown as Array<
        Omit<TaskTemplate, 'userIds' | 'nature'> & {
          nature?: TaskNature
          users: { user_id: string }[] | null
        }
      >
      return {
        supported: true,
        syncs,
        templates: rows.map(({ users, nature, ...t }) => ({
          ...t,
          nature: nature === 'routine' ? 'routine' : 'new',
          userIds: (users ?? []).map((u) => u.user_id),
        })),
      }
    },
  })
}

/** Groups that belong under a task type (unset groups belong under both). */
export function groupFitsType(groupNature: string | null | undefined, type: TaskNature): boolean {
  return !groupNature || groupNature === type
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['task-templates'] })
  void qc.invalidateQueries({ queryKey: ['task-categories'] })
  void qc.invalidateQueries({ queryKey: ['central-master', 'task_categories'] })
  void qc.invalidateQueries({ queryKey: ['master-audit'] })
  // Master tasks put tasks into people's Tasks lists and planning.
  void qc.invalidateQueries({ queryKey: ['tasks'] })
  void qc.invalidateQueries({ queryKey: ['open-task-count'] })
  void qc.invalidateQueries({ queryKey: ['notifications'] })
}

const toSyncResult = (value: unknown): TaskSyncResult => {
  const v = (value ?? {}) as Partial<Record<keyof TaskSyncResult, unknown>>
  const n = (x: unknown) => (typeof x === 'number' ? x : 0)
  return { created: n(v.created), updated: n(v.updated), removed: n(v.removed), kept: n(v.kept) }
}

/** Put a master task into the Tasks lists of the people it is for. */
async function syncTemplate(id: string): Promise<TaskSyncResult | null> {
  const { data, error } = await supabase.rpc('sync_task_template', { tid: id })
  if (error) {
    if (MISSING_FUNCTION.has(error.code)) return null
    throw error
  }
  return toSyncResult(data)
}

export function useSaveTaskTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      category_id: string
      title: string
      description: string
      /** Only sent once the database has the column (`syncs`). */
      nature?: TaskNature
      sort_order: number
      is_active: boolean
      userIds: string[]
    }): Promise<{ id: string; sync: TaskSyncResult | null }> => {
      const row = {
        category_id: input.category_id,
        title: input.title.trim(),
        description: input.description.trim() || null,
        sort_order: input.sort_order,
        is_active: input.is_active,
        ...(input.nature ? { nature: input.nature } : {}),
      }
      const query = input.id
        ? supabase.from('task_templates').update(row).eq('id', input.id).select('id')
        : supabase.from('task_templates').insert(row).select('id')
      const { data, error } = await query
      if (error) {
        if (error.code === '23505') throw new Error('This group already has a task with that name')
        throw error
      }
      const id = data?.[0]?.id
      if (!id) throw new Error('Not allowed to change the task master')
      const { error: usersError } = await supabase.rpc('set_task_template_users', {
        tid: id,
        uids: input.userIds,
      })
      if (usersError) throw usersError
      const sync = await syncTemplate(id)
      return { id, sync }
    },
    // Also after a failure: the master may be saved even if its Tasks sync was not.
    onSettled: () => invalidateAll(qc),
  })
}

export function useDeleteTaskTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string): Promise<TaskSyncResult | null> => {
      // Removes copies nobody has touched; started copies stay with their people.
      const rpc = await supabase.rpc('delete_task_template', { tid: id })
      if (!rpc.error) return toSyncResult(rpc.data)
      if (!MISSING_FUNCTION.has(rpc.error.code)) throw rpc.error
      const { data, error } = await supabase
        .from('task_templates')
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this task')
      return null
    },
    onSuccess: () => invalidateAll(qc),
  })
}

/** Put a task group under a task type (null = both). */
export function useSetGroupType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; nature: TaskNature | null }) => {
      const { data, error } = await supabase
        .from('task_categories')
        .update({ nature: input.nature })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change task groups')
    },
    onSuccess: () => invalidateAll(qc),
  })
}

/** Add a task group straight under a task type. */
export function useAddTaskGroup() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: { name: string; nature: TaskNature; sort_order: number }) => {
      const { data, error } = await supabase
        .from('task_categories')
        .insert({
          name: input.name.trim(),
          nature: input.nature,
          sort_order: input.sort_order,
          created_by: user?.id ?? null,
        })
        .select('id')
      if (error) throw error
      const id = data?.[0]?.id
      if (!id) throw new Error('Not allowed to add task groups')
      return id
    },
    onSuccess: () => invalidateAll(qc),
  })
}
