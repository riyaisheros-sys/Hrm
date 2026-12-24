import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { safeFileName } from '@/lib/storageKey'
import { useAuth } from '@/features/auth/auth-context'
import { todayInTz } from '@/features/attendance/geo'
import type { Tables } from '@/types/database.types'

/** Module with the training-management settings (optional before the migration). */
export type TrainingModule = Tables<'training_modules'> & {
  category?: string | null
  objective?: string | null
  expected_outcome?: string | null
  is_mandatory?: boolean
  default_days?: number | null
  has_assessment?: boolean
  pass_mark?: number | null
  requires_ack?: boolean
}
export type TrainingAttachment = Omit<Tables<'training_attachments'>, 'storage_path'> & {
  storage_path: string | null
  topic_id?: string | null
  url?: string | null
}
export type TrainingAssignment = Tables<'training_assignments'> & {
  due_date?: string | null
  started_at?: string | null
  topics_done?: string[]
  learning_notes?: string | null
  practical_work?: string | null
  feedback_rating?: number | null
  feedback?: string | null
  feedback_at?: string | null
  assessed_at?: string | null
  certificate_path?: string | null
  certificate_name?: string | null
  certificate_no?: string | null
  certificate_issued_at?: string | null
}
export interface TrainingTopic {
  id: string
  module_id: string
  sort_order: number
  title: string
  content: string
  video_url: string | null
}

/** Module settings saved with the module (needs the training migration). */
export interface ModuleSettings {
  category: string | null
  objective: string | null
  expected_outcome: string | null
  is_mandatory: boolean
  default_days: number | null
  has_assessment: boolean
  pass_mark: number | null
  requires_ack: boolean
}

/** Completion is separate from acknowledgement; old 'acknowledged' rows are completed. */
export type Completion = 'not_started' | 'in_progress' | 'completed'
export function completionOf(a: { status: string }): Completion {
  if (a.status === 'completed' || a.status === 'acknowledged') return 'completed'
  if (a.status === 'in_progress') return 'in_progress'
  return 'not_started'
}
export const COMPLETION_LABEL: Record<Completion, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
}
/** Past the expected completion date and not completed. */
export const isOverdue = (a: TrainingAssignment) =>
  !!a.due_date && completionOf(a) !== 'completed' && a.due_date < todayInTz()

export const isAcknowledged = (a: { status: string; acknowledged_at: string | null }) =>
  !!a.acknowledged_at || a.status === 'acknowledged'

export type AssignmentRow = TrainingAssignment & {
  assignee: { full_name: string; email: string; employee_code: string | null } | null
}

export type MyAssignmentRow = TrainingAssignment & {
  module: TrainingModule | null
}

export type MonitorRow = TrainingAssignment & {
  assignee: { full_name: string; email: string; employee_code: string | null } | null
  module: TrainingModule | null
}

export function useTrainingModules() {
  return useQuery({
    queryKey: ['training-modules'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('training_modules')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as TrainingModule[]
    },
  })
}

export function useCreateModule() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: { title: string; body: string; settings?: ModuleSettings }) => {
      const { data, error } = await supabase
        .from('training_modules')
        .insert({
          title: input.title,
          body: input.body,
          created_by: user?.id ?? null,
          ...(input.settings ?? {}),
        } as never)
        .select('id')
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training-modules'] }),
  })
}

export function useUpdateModule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      title: string
      body: string
      settings?: ModuleSettings
    }) => {
      const { data, error } = await supabase
        .from('training_modules')
        .update({ title: input.title, body: input.body, ...(input.settings ?? {}) } as never)
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit this training module')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training-modules'] })
      qc.invalidateQueries({ queryKey: ['my-trainings'] })
    },
  })
}

export function useDeleteModule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (moduleId: string) => {
      const { data, error } = await supabase
        .from('training_modules')
        .delete()
        .eq('id', moduleId)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this training module')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['training-modules'] })
      qc.invalidateQueries({ queryKey: ['my-trainings'] })
    },
  })
}

export function useTrainingAttachments(moduleId: string | null) {
  return useQuery({
    queryKey: ['training-attachments', moduleId],
    enabled: !!moduleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('training_attachments')
        .select('*')
        .eq('module_id', moduleId!)
        .order('created_at')
      if (error) throw error
      return (data ?? []) as unknown as TrainingAttachment[]
    },
  })
}

export function useUploadTrainingAttachment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { moduleId: string; file: File; topicId?: string | null }) => {
      const path = `training/${input.moduleId}/${crypto.randomUUID()}-${safeFileName(input.file.name)}`
      const up = await supabase.storage
        .from('documents')
        .upload(path, input.file, { upsert: false })
      if (up.error) throw up.error
      const { error } = await supabase.from('training_attachments').insert({
        module_id: input.moduleId,
        title: input.file.name,
        storage_path: path,
        ...(input.topicId ? { topic_id: input.topicId } : {}),
      } as never)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training-attachments'] }),
  })
}

export async function getTrainingAttachmentUrl(path: string) {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 60)
  if (error) throw error
  return data.signedUrl
}

/** All assignments for a module (manager view). */
export function useModuleAssignments(moduleId: string | null) {
  return useQuery({
    queryKey: ['training-assignments', moduleId],
    enabled: !!moduleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('training_assignments')
        .select(
          '*, assignee:profiles!training_assignments_user_id_fkey(full_name,email,employee_code)',
        )
        .eq('module_id', moduleId!)
        .order('assigned_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as AssignmentRow[]
    },
  })
}

export function useAssignTraining() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: { moduleId: string; userIds: string[]; dueDate?: string | null }) => {
      const { error } = await supabase.from('training_assignments').upsert(
        input.userIds.map((uid) => ({
          module_id: input.moduleId,
          user_id: uid,
          assigned_by: user?.id ?? null,
          ...(input.dueDate ? { due_date: input.dueDate } : {}),
        })) as never,
        { onConflict: 'module_id,user_id', ignoreDuplicates: true },
      )
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training-assignments'] }),
  })
}

/** My trainings with the module body/attachments (employee view). */
export function useMyTrainings() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-trainings', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('training_assignments')
        .select('*, module:training_modules(*)')
        .eq('user_id', user!.id)
        .order('assigned_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as MyAssignmentRow[]
    },
  })
}

const invalidateTraining = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['training-modules'] })
  qc.invalidateQueries({ queryKey: ['training-topics'] })
  qc.invalidateQueries({ queryKey: ['training-attachments'] })
  qc.invalidateQueries({ queryKey: ['training-assignments'] })
  qc.invalidateQueries({ queryKey: ['training-monitor'] })
  qc.invalidateQueries({ queryKey: ['my-trainings'] })
}

// training_topics is newer than the generated types.
const topicsTable = () => supabase.from('training_topics' as 'training_attachments')

/** Topics of a module, in order (empty before the migration). */
export function useTrainingTopics(moduleId: string | null) {
  return useQuery({
    queryKey: ['training-topics', moduleId],
    enabled: !!moduleId,
    queryFn: async () => {
      const { data, error } = await topicsTable()
        .select('*')
        .eq('module_id', moduleId!)
        .order('sort_order' as 'created_at')
        .order('created_at')
      if (error) return [] as TrainingTopic[]
      return (data ?? []) as unknown as TrainingTopic[]
    },
  })
}

export function useSaveTopic() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      moduleId: string
      title: string
      content: string
      videoUrl: string
      sortOrder?: number
    }) => {
      if (!input.title.trim()) throw new Error('Topic title is required')
      const values: Record<string, unknown> = {
        title: input.title.trim(),
        content: input.content,
        video_url: input.videoUrl.trim() || null,
      }
      if (input.sortOrder !== undefined) values.sort_order = input.sortOrder
      const { data, error } = input.id
        ? await topicsTable()
            .update(values as never)
            .eq('id', input.id)
            .select('id')
        : await topicsTable()
            .insert({ ...values, module_id: input.moduleId } as never)
            .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change training topics')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

export function useDeleteTopic() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (topic: { id: string; paths: string[] }) => {
      if (topic.paths.length) await supabase.storage.from('documents').remove(topic.paths)
      const { data, error } = await topicsTable().delete().eq('id', topic.id).select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete training topics')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

/** Save a new topic order (list in the order wanted). */
export function useReorderTopics() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const [index, id] of ids.entries()) {
        const { error } = await topicsTable()
          .update({ sort_order: index + 1 } as never)
          .eq('id', id)
        if (error) throw error
      }
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

/** A learning material that is a link (video, article, drive file …). */
export function useAddTrainingLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      moduleId: string
      topicId?: string | null
      title: string
      url: string
    }) => {
      const url = input.url.trim()
      if (!/^https?:\/\//i.test(url)) throw new Error('Links must start with http:// or https://')
      const { error } = await supabase.from('training_attachments').insert({
        module_id: input.moduleId,
        title: input.title.trim() || url,
        url,
        ...(input.topicId ? { topic_id: input.topicId } : {}),
      } as never)
      if (error) throw error
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

export function useDeleteTrainingAttachment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { id: string; storage_path: string | null }) => {
      if (a.storage_path) await supabase.storage.from('documents').remove([a.storage_path])
      const { data, error } = await supabase
        .from('training_attachments')
        .delete()
        .eq('id', a.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this material')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

/** Due date, assessment and certificate details of an assignment (training manager). */
export function useUpdateAssignmentAdmin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; patch: Partial<TrainingAssignment> }) => {
      const { data, error } = await supabase
        .from('training_assignments')
        .update(input.patch as never)
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change this assignment')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

export function useRemoveAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { id: string; certificate_path?: string | null }) => {
      if (a.certificate_path) await supabase.storage.from('documents').remove([a.certificate_path])
      const { data, error } = await supabase
        .from('training_assignments')
        .delete()
        .eq('id', a.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to remove this assignment')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

/** Upload (or replace) an employee's certificate for an assignment. */
export function useSaveCertificate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      assignment: { id: string; user_id: string; certificate_path?: string | null }
      file: File
      issuedAt: string
      certificateNo: string
    }) => {
      const path = `training-certificates/${input.assignment.user_id}/${input.assignment.id}-${crypto.randomUUID()}-${safeFileName(input.file.name)}`
      const up = await supabase.storage
        .from('documents')
        .upload(path, input.file, { upsert: false })
      if (up.error) throw up.error
      const { data, error } = await supabase
        .from('training_assignments')
        .update({
          certificate_issued: true,
          certificate_path: path,
          certificate_name: input.file.name,
          certificate_issued_at: input.issuedAt || null,
          certificate_no: input.certificateNo.trim() || null,
        } as never)
        .eq('id', input.assignment.id)
        .select('id')
      if (error || !data?.length) {
        await supabase.storage.from('documents').remove([path])
        throw error ?? new Error('Not allowed to save the certificate')
      }
      // Replaced: the old file goes once the new one is saved.
      if (input.assignment.certificate_path)
        await supabase.storage.from('documents').remove([input.assignment.certificate_path])
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

export function useRemoveCertificate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { id: string; certificate_path?: string | null }) => {
      const { data, error } = await supabase
        .from('training_assignments')
        .update({
          certificate_issued: false,
          certificate_path: null,
          certificate_name: null,
          certificate_no: null,
          certificate_issued_at: null,
        } as never)
        .eq('id', a.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to remove the certificate')
      if (a.certificate_path) await supabase.storage.from('documents').remove([a.certificate_path])
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

export async function getCertificateUrl(path: string, download?: string) {
  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(path, 120, download ? { download } : undefined)
  if (error) throw error
  return data.signedUrl
}

/** Employee: progress, learning notes, practical work and feedback on my training. */
export function useUpdateMyTraining() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; patch: Partial<TrainingAssignment> }) => {
      const { data, error } = await supabase
        .from('training_assignments')
        .update(input.patch as never)
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Could not update this training')
    },
    onSuccess: () => invalidateTraining(qc),
  })
}

/** Every assignment with its training and employee (monitoring and history). */
export function useTrainingMonitor() {
  return useQuery({
    queryKey: ['training-monitor'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('training_assignments')
        .select(
          '*, module:training_modules(*), assignee:profiles!training_assignments_user_id_fkey(full_name,email,employee_code)',
        )
        .order('assigned_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as MonitorRow[]
    },
  })
}
