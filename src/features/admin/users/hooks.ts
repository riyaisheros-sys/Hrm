import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { safeFileName } from '@/lib/storageKey'
import type { Tables } from '@/types/database.types'

export interface UserRow extends Tables<'profiles'> {
  user_roles: { role_id: string; roles: { slug: string; name: string } | null }[]
}

// NOTE: department/team are resolved client-side (not embedded) because there
// are two relationships between profiles and teams (team_id and a team's
// reporting_manager_id), which makes a direct embed ambiguous in PostgREST.
export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*, user_roles(role_id, roles(slug,name))')
        .order('full_name')
      if (error) throw error
      return (data ?? []) as unknown as UserRow[]
    },
  })
}

export interface ProfileUpdate {
  id: string
  full_name?: string
  department_id?: string | null
  team_id?: string | null
  reporting_manager_id?: string | null
  status?: 'active' | 'inactive'
  avatar_url?: string | null
  task_capacity?: number | null
  kra?: string | null
  kpi?: string | null
  kra_value?: number | null
  kpi_value?: number | null
  designation_id?: string | null
  attendance_exempt?: boolean | null
  phone?: string | null
  employee_type?: string | null
  work_location?: string | null
  date_of_joining?: string | null
  work_experience?: string | null
}

/** Private personal details (the employee and user admins only). */
export interface EmployeePersonal {
  gender: string | null
  date_of_birth: string | null
  marital_status: string | null
  personal_email: string | null
  present_address: string | null
  permanent_address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
}
const personalTable = () => supabase.from('employee_personal_details' as 'assets')

/** `supported` is false until the employee-details database update is applied. */
export function useEmployeePersonal(userId: string | null) {
  return useQuery({
    queryKey: ['employee-personal', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await personalTable()
        .select('*')
        .eq('user_id' as 'id', userId!)
        .maybeSingle()
      if (error) {
        if (['42P01', 'PGRST205'].includes(error.code)) return { supported: false, details: null }
        throw error
      }
      return { supported: true, details: data as unknown as EmployeePersonal | null }
    },
  })
}

export async function saveEmployeePersonal(userId: string, values: EmployeePersonal) {
  const { error } = await personalTable().upsert(
    { user_id: userId, ...values } as never,
    { onConflict: 'user_id' },
  )
  if (error) throw error
}

export async function uploadProfilePicture(userId: string, file: File) {
  const path = `avatars/${userId}/${crypto.randomUUID()}-${safeFileName(file.name)}`
  const uploaded = await supabase.storage.from('documents').upload(path, file)
  if (uploaded.error) throw uploaded.error
  const signed = await supabase.storage.from('documents').createSignedUrl(path, 60 * 60 * 24 * 365)
  if (signed.error) throw signed.error
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: signed.data.signedUrl })
    .eq('id', userId)
  if (error) throw error
  return signed.data.signedUrl
}

export function useUpdateProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: ProfileUpdate) => {
      // Newer columns are not in the generated types yet.
      const { error } = await supabase.from('profiles').update(fields as never).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

export interface LeaveQuotaInput {
  leaveTypeId: string
  allocated: number
}

export interface NewEmployee {
  // Work and personal details are saved right after the account is created.
  email: string
  password: string
  fullName: string
  employeeCode?: string
  departmentId?: string | null
  teamId?: string | null
  managerId?: string | null
  roleIds: string[]
  leaveQuotas?: LeaveQuotaInput[]
  kra?: string | null
  kpi?: string | null
  kra_value?: number | null
  kpi_value?: number | null
}

export function useCreateEmployee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: NewEmployee) => {
      const { data, error } = await supabase.functions.invoke('manage-employee', {
        body: { action: 'create', ...input },
      })
      if (error) throw error
      return data as { ok: boolean; userId: string }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

/** Change a user's login email and/or password via the admin Edge Function. */
export function useUpdateCredentials() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { userId: string; email?: string; password?: string }) => {
      const { error } = await supabase.functions.invoke('manage-employee', {
        body: { action: 'update-credentials', ...input },
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

/** Current-year leave allocations for one user (admin view, for the edit form). */
export function useUserLeaveBalances(userId: string | null) {
  return useQuery({
    queryKey: ['user-leave-balances', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leave_balances')
        .select('leave_type_id, allocated, used')
        .eq('user_id', userId!)
        .eq('year', new Date().getFullYear())
      if (error) throw error
      return data
    },
  })
}

/** Reconcile a user's current-year leave quotas via the admin Edge Function. */
export function useSetLeaveQuotas() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { userId: string; quotas: LeaveQuotaInput[] }) => {
      const { error } = await supabase.functions.invoke('manage-employee', {
        body: { action: 'set-leave-quotas', ...input },
      })
      if (error) throw error
    },
    onSuccess: (_, { userId }) => {
      qc.invalidateQueries({ queryKey: ['user-leave-balances', userId] })
      qc.invalidateQueries({ queryKey: ['my-balances'] })
    },
  })
}

export function useDeleteEmployee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.functions.invoke('manage-employee', {
        body: { action: 'delete', userId },
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

/** Reconcile a user's role assignments to exactly `roleIds`. */
export function useSetUserRoles() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, roleIds }: { userId: string; roleIds: string[] }) => {
      const { data: current, error: e1 } = await supabase
        .from('user_roles')
        .select('id, role_id')
        .eq('user_id', userId)
      if (e1) throw e1

      const currentIds = new Set((current ?? []).map((r) => r.role_id))
      const desired = new Set(roleIds)
      const toAdd = roleIds.filter((id) => !currentIds.has(id))
      const toRemove = (current ?? []).filter((r) => !desired.has(r.role_id))

      if (toAdd.length) {
        const { error } = await supabase
          .from('user_roles')
          .insert(toAdd.map((role_id) => ({ user_id: userId, role_id })))
        if (error) throw error
      }
      for (const r of toRemove) {
        const { error } = await supabase.from('user_roles').delete().eq('id', r.id)
        if (error) throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}

export function useUserFieldAccess(userId: string, module: string) {
  return useQuery({
    queryKey: ['user-field-access', userId, module],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_field_access')
        .select('field_key,is_visible')
        .eq('user_id', userId)
        .eq('module', module)
      if (error) throw error
      return new Map(data.map((item) => [item.field_key, item.is_visible]))
    },
  })
}

export function useSetUserFieldAccess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      userId: string
      module: string
      fieldKey: string
      visible: boolean
    }) => {
      const { error } = await supabase.from('user_field_access').upsert({
        user_id: input.userId,
        module: input.module,
        field_key: input.fieldKey,
        is_visible: input.visible,
      })
      if (error) throw error
    },
    onSuccess: (_, input) =>
      qc.invalidateQueries({ queryKey: ['user-field-access', input.userId, input.module] }),
  })
}
