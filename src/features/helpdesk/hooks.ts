import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import type { Tables } from '@/types/database.types'

export type Ticket = Tables<'tickets'>

export function useTickets() {
  return useQuery({
    queryKey: ['tickets'],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tickets')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useRaiseTicket() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (input: {
      category: string
      subject: string
      description?: string
      priority: string
    }) => {
      const { error } = await supabase.from('tickets').insert({
        raised_by: user!.id,
        category: input.category,
        subject: input.subject,
        description: input.description || null,
        priority: input.priority,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tickets'] }),
  })
}

export function useUpdateTicket() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      status?: Ticket['status']
      escalated?: boolean
      assignedTo?: string | null
      subject?: string
      description?: string
      category?: string
      priority?: string
    }) => {
      const patch: {
        status?: Ticket['status']
        escalated?: boolean
        assigned_to?: string | null
        subject?: string
        description?: string | null
        category?: string
        priority?: string
      } = {}
      if (input.status) patch.status = input.status
      if (input.escalated != null) patch.escalated = input.escalated
      if (input.assignedTo !== undefined) patch.assigned_to = input.assignedTo
      if (input.subject !== undefined) patch.subject = input.subject.trim()
      if (input.description !== undefined) patch.description = input.description.trim() || null
      if (input.category !== undefined) patch.category = input.category
      if (input.priority !== undefined) patch.priority = input.priority
      const { data, error } = await supabase
        .from('tickets')
        .update(patch)
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit this ticket')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tickets'] }),
  })
}

export function useDeleteTicket() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tickets').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tickets'] }),
  })
}

export function isSlaBreached(t: Ticket): boolean {
  if (t.status === 'resolved' || t.status === 'closed') return false
  return !!t.sla_due_at && new Date(t.sla_due_at).getTime() < Date.now()
}
