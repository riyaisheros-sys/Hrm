import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import type { TaskNature } from './hooks'

/**
 * Task master (Centralized Masters): Task type → task group → task → users.
 *
 * - A task group carries a task type (`nature`); null = not set yet, shown
 *   under both types.
 * - Task templates are the tasks defined under a group. A template with no
 *   users is for everyone; otherwise only for the users named. The database
 *   only returns the templates a person may see (managers see all).
 */

export interface TaskTemplate {
  id: string
  category_id: string
  title: string
  description: string | null
  sort_order: number
  is_active: boolean
  /** Who the task is for; empty = everyone. */
  userIds: string[]
}

export interface TaskTemplates {
  /** False until the task master database update is applied. */
  supported: boolean
  templates: TaskTemplate[]
}

const MISSING = new Set(['PGRST205', '42P01', 'PGRST200'])

export function useTaskTemplates() {
  return useQuery({
    queryKey: ['task-templates'],
    queryFn: async (): Promise<TaskTemplates> => {
      const { data, error } = await supabase
        .from('task_templates')
        .select(
          'id, category_id, title, description, sort_order, is_active, users:task_template_users(user_id)',
        )
        .order('sort_order')
        .order('title')
      if (error) {
        if (MISSING.has(error.code)) return { supported: false, templates: [] }
        throw error
      }
      const rows = (data ?? []) as unknown as Array<
        Omit<TaskTemplate, 'userIds'> & { users: { user_id: string }[] | null }
      >
      return {
        supported: true,
        templates: rows.map(({ users, ...t }) => ({
          ...t,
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
}

export function useSaveTaskTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      category_id: string
      title: string
      description: string
      sort_order: number
      is_active: boolean
      userIds: string[]
    }) => {
      const row = {
        category_id: input.category_id,
        title: input.title.trim(),
        description: input.description.trim() || null,
        sort_order: input.sort_order,
        is_active: input.is_active,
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
      return id
    },
    onSuccess: () => invalidateAll(qc),
  })
}

export function useDeleteTaskTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('task_templates')
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this task')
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
