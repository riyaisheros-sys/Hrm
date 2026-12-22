import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database.types'

export type OnboardingTemplate = Tables<'onboarding_templates'>
export type OnboardingItem = Tables<'onboarding_items'>

/**
 * Templates, optionally limited to some document types. `null` means the
 * types are still loading, so nothing is fetched yet.
 */
export function useTemplates(docTypes?: readonly string[] | null) {
  return useQuery({
    queryKey: ['onboarding-templates', docTypes ?? 'all'],
    enabled: docTypes !== null,
    queryFn: async () => {
      let q = supabase.from('onboarding_templates').select('*').order('created_at')
      if (docTypes) {
        if (!docTypes.length) return []
        q = q.in('doc_type', [...docTypes])
      }
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

export type LetterStage = 'joining' | 'exit'
export interface LetterType {
  id?: string
  code: string
  name: string
  is_active: boolean
}

// Used until the letter types migration is on the database.
const FALLBACK_LETTER_TYPES: Record<LetterStage, LetterType[]> = {
  joining: [
    ['offer', 'Offer letter'],
    ['appointment', 'Appointment letter'],
    ['joining', 'Joining letter'],
    ['contract', 'Employment contract'],
    ['nda', 'NDA'],
    ['confidentiality', 'Confidentiality agreement'],
    ['welcome', 'Welcome letter'],
  ].map(([code, name]) => ({ code, name, is_active: true })),
  exit: [
    ['experience', 'Experience letter'],
    ['relieving', 'Relieving letter'],
    ['no_due', 'No-due certificate'],
    ['exit_other', 'Other exit letter'],
  ].map(([code, name]) => ({ code, name, is_active: true })),
}

/**
 * Letter document types for joining or exit templates, from the Document Types
 * master. `managed` is false while the database still uses the fixed list.
 */
export function useLetterTypes(stage: LetterStage) {
  return useQuery({
    queryKey: ['document-types', 'letters', stage],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('document_types')
        .select('*')
        .order('sort_order' as never)
        .order('name')
      if (error) throw error
      const rows = (data ?? []) as unknown as Array<Record<string, unknown>>
      if (!rows.some((r) => 'letter_stage' in r))
        return { managed: false, types: FALLBACK_LETTER_TYPES[stage] }
      return {
        managed: true,
        types: rows
          .filter((r) => r.letter_stage === stage)
          .map((r) => ({
            id: String(r.id),
            code: String(r.code),
            name: String(r.name),
            is_active: r.is_active !== false,
          })),
      }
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

export function useSaveLetterType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      name: string
      stage: LetterStage
      is_active?: boolean
    }) => {
      const name = input.name.trim()
      if (!name) throw new Error('Name is required')
      const table = supabase.from('document_types')
      let sortOrder = 0
      if (!input.id) {
        // New types go to the end of the Masters order.
        const { data: last } = await supabase
          .from('document_types')
          .select('sort_order' as never)
          .order('sort_order' as never, { ascending: false })
          .limit(1)
        sortOrder = Number((last?.[0] as { sort_order?: number } | undefined)?.sort_order ?? 0) + 1
      }
      const { data, error } = input.id
        ? await table
            .update({ name, is_active: input.is_active ?? true } as never)
            .eq('id', input.id)
            .select('id')
        : await table
            .insert({
              code: codeFor(name),
              name,
              letter_stage: input.stage,
              sort_order: sortOrder,
            } as never)
            .select('id')
      if (error) {
        if (error.code === '23505')
          throw new Error(
            'A document type with this name already exists (see Masters → Document Types). Use a different name.',
          )
        throw error
      }
      if (!data?.length) throw new Error('Not allowed to change document types')
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-types'] })
      qc.invalidateQueries({ queryKey: ['central-master', 'document_types'] })
    },
  })
}

export function useCreateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { docType: string; title: string; body: string }) => {
      const { error } = await supabase
        .from('onboarding_templates')
        .insert({ doc_type: input.docType, title: input.title, body: input.body })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['onboarding-templates'] }),
  })
}

export function useUpdateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; docType: string; title: string; body: string }) => {
      const { data, error } = await supabase
        .from('onboarding_templates')
        .update({ doc_type: input.docType, title: input.title, body: input.body })
        .eq('id', input.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit this template')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['onboarding-templates'] }),
  })
}

export function useDeleteTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('onboarding_templates')
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this template')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['onboarding-templates'] }),
  })
}

export function useOnboarding(employeeId: string | null) {
  return useQuery({
    queryKey: ['onboarding', employeeId],
    enabled: !!employeeId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('onboarding')
        .select('*')
        .eq('employee_id', employeeId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useStartOnboarding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (employeeId: string) => {
      const { error } = await supabase.rpc('start_onboarding', { p_employee: employeeId })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding'] })
      qc.invalidateQueries({ queryKey: ['onboarding-items'] })
    },
  })
}

export function useOnboardingItems(onboardingId: string | null) {
  return useQuery({
    queryKey: ['onboarding-items', onboardingId],
    enabled: !!onboardingId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('onboarding_items')
        .select('*')
        .eq('onboarding_id', onboardingId!)
        .order('label')
      if (error) throw error
      return data
    },
  })
}

export function useUpdateItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; status: OnboardingItem['status'] }) => {
      const { error } = await supabase
        .from('onboarding_items')
        .update({ status: input.status })
        .eq('id', input.id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['onboarding-items'] }),
  })
}
