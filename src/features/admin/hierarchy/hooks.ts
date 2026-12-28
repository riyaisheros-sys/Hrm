import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database.types'

export type Company = Tables<'companies'>
export type Department = Tables<'departments'>
export type Team = Tables<'teams'>

export function useCompanies() {
  return useQuery({
    queryKey: ['companies'],
    queryFn: async () => {
      const { data, error } = await supabase.from('companies').select('*').order('name')
      if (error) throw error
      return data
    },
  })
}

export function useSaveCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id?: string; name: string }) => {
      if (!input.name.trim()) throw new Error('Company name is required')
      const { error } = input.id
        ? await supabase.from('companies').update({ name: input.name.trim() }).eq('id', input.id)
        : await supabase.from('companies').insert({ name: input.name.trim() })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['companies'] }),
  })
}

export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('departments')
        .select('*, company:companies(name)')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

export function useTeams() {
  return useQuery({
    queryKey: ['teams'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teams')
        .select('*, department:departments(name)')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

export function useCreateDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { company_id: string; name: string }) => {
      const { error } = await supabase.from('departments').insert(input)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['departments'] }),
  })
}

export function useUpdateDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; name: string; company_id: string }) => {
      const { data, error } = await supabase
        .from('departments')
        .update({ name: input.name, company_id: input.company_id })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit departments')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['departments'] })
      qc.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

export function useDeleteDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('departments').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['departments'] })
      qc.invalidateQueries({ queryKey: ['teams'] })
    },
  })
}

export function useCreateTeam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { department_id: string; name: string }) => {
      const { error } = await supabase.from('teams').insert(input)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export function useUpdateTeam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; name: string; department_id: string }) => {
      const { data, error } = await supabase
        .from('teams')
        .update({ name: input.name, department_id: input.department_id })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit teams')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teams'] })
      qc.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

export function useUpdateTeamManager() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ teamId, managerId }: { teamId: string; managerId: string | null }) => {
      const { error } = await supabase
        .from('teams')
        .update({ reporting_manager_id: managerId })
        .eq('id', teamId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teams'] }),
  })
}

/**
 * Put employees in a department (and sub-department). For a department
 * without sub-departments `teamId` is null, which also takes them out of a
 * sub-department of another department.
 */
export function useAssignMembers() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      userIds: string[]
      departmentId: string
      teamId: string | null
    }) => {
      if (input.userIds.length === 0) return
      const { data, error } = await supabase
        .from('profiles')
        .update({ department_id: input.departmentId, team_id: input.teamId })
        .in('id', input.userIds)
        .select('id')
      if (error) throw error
      if ((data?.length ?? 0) < input.userIds.length)
        throw new Error('You are not allowed to change these employees.')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['people-directory'] })
    },
  })
}

export function useDeleteTeam() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('teams').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teams'] }),
  })
}
