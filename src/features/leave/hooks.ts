import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import type { Tables } from '@/types/database.types'

export type LeaveType = Tables<'leave_types'>
export type Holiday = Tables<'holidays'>
export type LeaveBalance = Tables<'leave_balances'>

export interface LeaveRequestRow extends Tables<'leave_requests'> {
  leave_type: { name: string; is_paid: boolean } | null
  requester: { full_name: string; email: string } | null
}

export interface BalanceRow extends LeaveBalance {
  leave_type: { name: string } | null
}

const YEAR = new Date().getFullYear()

export type LeaveDuration = 'full_day' | 'half_day' | 'quarter_day'

export const DURATION_LABEL: Record<LeaveDuration, string> = {
  full_day: 'Full day',
  half_day: 'Half day',
  quarter_day: 'Quarter day',
}

export const DURATION_FACTOR: Record<LeaveDuration, number> = {
  full_day: 1,
  half_day: 0.5,
  quarter_day: 0.25,
}

export function useLeaveTypes() {
  return useQuery({
    queryKey: ['leave-types'],
    queryFn: async () => {
      const { data, error } = await supabase.from('leave_types').select('*').order('sort_order')
      if (error) throw error
      return data
    },
  })
}

export function useHolidays() {
  return useQuery({
    queryKey: ['holidays'],
    queryFn: async () => {
      const { data, error } = await supabase.from('holidays').select('*').order('holiday_date')
      if (error) throw error
      return data
    },
  })
}

export function useMyLeaveRequests() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-leave', user?.id],
    enabled: !!user,
    refetchInterval: 30_000, // resilience fallback alongside realtime
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leave_requests')
        .select('*, leave_type:leave_types(name,is_paid)')
        .eq('user_id', user!.id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as LeaveRequestRow[]
    },
  })
}

/** The signed-in user's balances for a year (this year by default). */
export function useMyBalances(year: number = YEAR) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-balances', user?.id, year],
    enabled: !!user,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leave_balances')
        .select('*, leave_type:leave_types(name)')
        .eq('user_id', user!.id)
        .eq('year', year)
      if (error) throw error
      return (data ?? []) as unknown as BalanceRow[]
    },
  })
}

export function useApplyLeave() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: {
      leaveTypeId: string
      startDate: string
      endDate: string
      duration: LeaveDuration
      reason: string
    }) => {
      const { error } = await supabase.from('leave_requests').insert({
        user_id: user!.id,
        leave_type_id: input.leaveTypeId,
        start_date: input.startDate,
        end_date: input.endDate,
        duration: input.duration,
        reason: input.reason || null,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-leave'] }),
  })
}

/** One application saved as several requests (paid + unpaid): all or nothing. */
export function useApplySplitLeave() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: {
      parts: Array<{ leaveTypeId: string; startDate: string; endDate: string }>
      reason: string
    }) => {
      const { error } = await supabase.from('leave_requests').insert(
        input.parts.map((p) => ({
          user_id: user!.id,
          leave_type_id: p.leaveTypeId,
          start_date: p.startDate,
          end_date: p.endDate,
          duration: 'full_day',
          reason: input.reason || null,
        })),
      )
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-leave'] }),
  })
}

/** Change a leave request (own pending; an approver also edits approved ones). */
export function useEditLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      leaveTypeId: string
      startDate: string
      endDate: string
      duration: LeaveDuration
      reason: string
      remarks?: string
    }) => {
      const { error } = await supabase.rpc('edit_leave_request' as never, {
        p_request: input.id,
        p_leave_type: input.leaveTypeId,
        p_start: input.startDate,
        p_end: input.endDate,
        p_duration: input.duration,
        p_reason: input.reason,
        p_remarks: input.remarks ?? null,
      } as never)
      if (error) {
        if (error.code === 'PGRST202')
          throw new Error('Editing leave needs the pending database update.')
        throw error
      }
    },
    onSuccess: () => {
      for (const key of ['my-leave', 'leave-all', 'leave-approvals', 'my-balances'])
        qc.invalidateQueries({ queryKey: [key] })
    },
  })
}

export function useCancelLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('leave_requests')
        .update({ status: 'cancelled' })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-leave'] }),
  })
}

export function usePendingApprovals() {
  return useQuery({
    queryKey: ['leave-approvals'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leave_requests')
        .select(
          '*, leave_type:leave_types(name,is_paid), requester:profiles!leave_requests_user_id_fkey(full_name,email)',
        )
        .eq('status', 'pending')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as LeaveRequestRow[]
    },
  })
}

/** All leave requests across the org — for admin insights + remark management. */
export function useAllLeaveRequests() {
  return useQuery({
    queryKey: ['leave-all'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leave_requests')
        .select(
          '*, leave_type:leave_types(name,is_paid), requester:profiles!leave_requests_user_id_fkey(full_name,email)',
        )
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as LeaveRequestRow[]
    },
  })
}

/** Set/clear the free-form admin remark on a leave request (any status). */
export function useSetLeaveRemark() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { id: string; remark: string }) => {
      const { error } = await supabase
        .from('leave_requests')
        .update({ admin_remarks: args.remark.trim() || null })
        .eq('id', args.id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-all'] })
      qc.invalidateQueries({ queryKey: ['leave-approvals'] })
      qc.invalidateQueries({ queryKey: ['my-leave'] })
    },
  })
}

export function useDecideLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { id: string; decision: 'approved' | 'rejected'; remarks?: string }) => {
      const { error } = await supabase.rpc('decide_leave', {
        p_request: args.id,
        p_decision: args.decision,
        p_remarks: args.remarks ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-approvals'] })
      qc.invalidateQueries({ queryKey: ['my-leave'] })
      qc.invalidateQueries({ queryKey: ['my-balances'] })
    },
  })
}

export function useDeleteLeaveRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { id: string; reason?: string }) => {
      const { error } = await supabase.rpc('delete_leave_request', {
        p_request: args.id,
        p_reason: args.reason || undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-leave'] })
      qc.invalidateQueries({ queryKey: ['leave-all'] })
      qc.invalidateQueries({ queryKey: ['leave-approvals'] })
      qc.invalidateQueries({ queryKey: ['my-balances'] })
    },
  })
}

export function useCreateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { name: string; date: string }) => {
      const { error } = await supabase
        .from('holidays')
        .insert({ name: input.name, holiday_date: input.date })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['holidays'] }),
  })
}

export function useUpdateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; name: string; date: string }) => {
      const { data, error } = await supabase
        .from('holidays')
        .update({ name: input.name, holiday_date: input.date })
        .eq('id', input.id)
        .select('id')
      if (error) {
        if (error.code === '23505') throw new Error('There is already a holiday on this date')
        throw error
      }
      if (!data?.length) throw new Error('Not allowed to edit this holiday')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['holidays'] }),
  })
}

export function useDeleteHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('holidays').delete().eq('id', id).select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this holiday')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['holidays'] }),
  })
}

export function useLeaveRealtime() {
  const qc = useQueryClient()
  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null
    void (async () => {
      const { data } = await supabase.auth.getSession()
      if (cancelled) return
      if (data.session) supabase.realtime.setAuth(data.session.access_token)
      channel = supabase
        .channel('leave-rt')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, () => {
          qc.invalidateQueries({ queryKey: ['my-leave'] })
          qc.invalidateQueries({ queryKey: ['leave-approvals'] })
          qc.invalidateQueries({ queryKey: ['my-balances'] })
        })
        .subscribe()
    })()
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [qc])
}
