import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { safeFileName } from '@/lib/storageKey'
import { useAuth } from '@/features/auth/auth-context'
import { useMemo } from 'react'
import { useProfile } from '@/features/rbac/profile-context'
import type { Tables } from '@/types/database.types'

/** Policy row; the newer columns are optional so the app works before the migration. */
export type Policy = Tables<'policies'> & {
  applies_all?: boolean
  applies_user_ids?: string[]
  applies_department_ids?: string[]
  applies_team_ids?: string[]
  applies_designation_ids?: string[]
  effective_date?: string | null
  requires_ack?: boolean
  module?: string | null
  deactivated_at?: string | null
}

/** HRMS modules a policy can be linked to (shown on that module's page). */
export const POLICY_MODULES: { value: string; label: string; href: string }[] = [
  { value: 'attendance', label: 'Attendance', href: '/attendance' },
  { value: 'leave', label: 'Leave', href: '/leave' },
  { value: 'planning', label: 'Planning', href: '/planning' },
  { value: 'tasks', label: 'Tasks', href: '/tasks' },
  { value: 'salary', label: 'Salary', href: '/salary' },
  { value: 'expenses', label: 'Office Expenses', href: '/expenses' },
  { value: 'appraisal', label: 'Appraisals', href: '/appraisal' },
  { value: 'training', label: 'Training', href: '/training' },
  { value: 'assets', label: 'Assets', href: '/my-assets' },
  { value: 'helpdesk', label: 'Helpdesk', href: '/helpdesk' },
  { value: 'lifecycle', label: 'Joining & Exit', href: '/admin/lifecycle' },
  { value: 'documents', label: 'Doc Vault', href: '/documents' },
]

export interface PolicyAudience {
  id: string
  department_id: string | null
  team_id?: string | null
  designation_id?: string | null
}

/** Does the policy apply to this person? (Same rule as policy_applies_to in the database.) */
export function policyAppliesTo(p: Policy, person: PolicyAudience | null | undefined) {
  if (p.applies_all !== false) return true
  if (!person) return false
  return (
    (p.applies_user_ids ?? []).includes(person.id) ||
    (!!person.department_id && (p.applies_department_ids ?? []).includes(person.department_id)) ||
    (!!person.team_id && (p.applies_team_ids ?? []).includes(person.team_id)) ||
    (!!person.designation_id && (p.applies_designation_ids ?? []).includes(person.designation_id))
  )
}

/** Acknowledgement is asked for unless the policy marks it optional. */
export const needsAck = (p: Policy) => p.requires_ack !== false
export type PolicyVersion = Tables<'policy_versions'>

export interface PolicyAttachment {
  path: string
  name: string
}

export function parseAttachments(raw: unknown): PolicyAttachment[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
    .map((a) => ({ path: String(a.path ?? ''), name: String(a.name ?? '') }))
    .filter((a) => a.path)
}

export async function getPolicyAttachmentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 60)
  if (error) return null
  return data.signedUrl
}

export function usePolicies() {
  return useQuery({
    queryKey: ['policies'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('policies')
        .select('*')
        .eq('is_active', true)
        .order('category')
      if (error) throw error
      return data as Policy[]
    },
  })
}

/** Every policy, deactivated ones too (Policy Management). */
export function useAllPolicies() {
  return useQuery({
    queryKey: ['policies', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('policies')
        .select('*')
        .order('is_active', { ascending: false })
        .order('category')
      if (error) throw error
      return data as Policy[]
    },
  })
}

/** Active, published policies that apply to the signed-in employee. */
export function useMyPolicies() {
  const { profile } = useProfile()
  const query = usePolicies()
  const data = useMemo(
    () =>
      (query.data ?? []).filter(
        (p) =>
          p.current_version > 0 && policyAppliesTo(p, profile as unknown as PolicyAudience | null),
      ),
    [query.data, profile],
  )
  return { ...query, data }
}

/** Who acknowledged a policy version, and when. */
export function usePolicyAcks(versionId: string | null) {
  return useQuery({
    queryKey: ['policy-acks', versionId],
    enabled: !!versionId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('policy_acknowledgements')
        .select('user_id,acknowledged_at')
        .eq('policy_version_id', versionId!)
      if (error) throw error
      return new Map((data ?? []).map((a) => [a.user_id, a.acknowledged_at]))
    },
  })
}

export function usePolicyVersions(policyId: string | null) {
  return useQuery({
    queryKey: ['policy-versions', policyId],
    enabled: !!policyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('policy_versions')
        .select('*')
        .eq('policy_id', policyId!)
        .order('version', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useAllVersions() {
  return useQuery({
    queryKey: ['policy-versions-all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('policy_versions').select('*')
      if (error) throw error
      return data
    },
  })
}

export function useMyAcknowledgements() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-acks', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('policy_acknowledgements')
        .select('policy_version_id,acknowledged_at')
        .eq('user_id', user!.id)
      if (error) throw error
      // Version id → when I acknowledged it (a Map, so `.has` still works).
      return new Map((data ?? []).map((a) => [a.policy_version_id, a.acknowledged_at]))
    },
  })
}

export function useCreatePolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { category: string; title: string; settings?: PolicySettings }) => {
      const { data, error } = await supabase
        .from('policies')
        .insert({
          category: input.category,
          title: input.title,
          ...(input.settings ?? {}),
        } as never)
        .select('id')
        .single()
      if (error) throw error
      return (data as { id: string }).id
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  })
}

/** Applicability, effective date, acknowledgement and module (needs the migration). */
export interface PolicySettings {
  applies_all: boolean
  applies_user_ids: string[]
  applies_department_ids: string[]
  applies_team_ids: string[]
  applies_designation_ids: string[]
  effective_date: string | null
  requires_ack: boolean
  module: string | null
}

export function useUpdatePolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      category: string
      title: string
      settings?: PolicySettings
    }) => {
      const { data, error } = await supabase
        .from('policies')
        .update({
          category: input.category,
          title: input.title,
          ...(input.settings ?? {}),
        } as never)
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit policies')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  })
}

/** Turn a policy off (hidden from employees, kept with its history) or back on. */
export function useSetPolicyActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; active: boolean }) => {
      const { data, error } = await supabase
        .from('policies')
        .update({ is_active: input.active })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change policies')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  })
}

export function useAddPolicyAttachment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { policyId: string; file: File }) => {
      const path = `policies/${input.policyId}/${crypto.randomUUID()}-${safeFileName(input.file.name)}`
      const up = await supabase.storage
        .from('documents')
        .upload(path, input.file, { upsert: false })
      if (up.error) throw up.error
      // Read-modify-write the attachments array.
      const { data: current, error: readErr } = await supabase
        .from('policies')
        .select('attachments')
        .eq('id', input.policyId)
        .single()
      if (readErr) throw readErr
      const list = parseAttachments(current?.attachments)
      list.push({ path, name: input.file.name })
      const { error } = await supabase
        .from('policies')
        .update({ attachments: list as unknown as Tables<'policies'>['attachments'] })
        .eq('id', input.policyId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  })
}

export function useRemovePolicyAttachment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { policyId: string; path: string }) => {
      await supabase.storage.from('documents').remove([input.path])
      const { data: current, error: readErr } = await supabase
        .from('policies')
        .select('attachments')
        .eq('id', input.policyId)
        .single()
      if (readErr) throw readErr
      const list = parseAttachments(current?.attachments).filter((a) => a.path !== input.path)
      const { error } = await supabase
        .from('policies')
        .update({ attachments: list as unknown as Tables<'policies'>['attachments'] })
        .eq('id', input.policyId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['policies'] }),
  })
}

export function useDeletePolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (policy: { id: string; attachments?: unknown }) => {
      // Best-effort cleanup of attachment objects (versions cascade via FK).
      const paths = parseAttachments(policy.attachments).map((a) => a.path)
      if (paths.length) await supabase.storage.from('documents').remove(paths)
      const { error } = await supabase.from('policies').delete().eq('id', policy.id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['policies'] })
      qc.invalidateQueries({ queryKey: ['policy-versions-all'] })
    },
  })
}

export function usePublishVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { policyId: string; content: string; changeNote?: string }) => {
      const { data, error } = await supabase.rpc('publish_policy_version', {
        p_policy: input.policyId,
        p_content: input.content,
        p_change_note: input.changeNote ?? undefined,
      })
      if (error) throw error
      return data as { version?: number; notified?: number } | null
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['policies'] })
      qc.invalidateQueries({ queryKey: ['policy-versions'] })
      qc.invalidateQueries({ queryKey: ['policy-versions-all'] })
    },
  })
}

export function useAcknowledgePolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (versionId: string) => {
      const { error } = await supabase.rpc('acknowledge_policy', { p_version: versionId })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-acks'] })
      qc.invalidateQueries({ queryKey: ['policy-acks'] })
    },
  })
}
