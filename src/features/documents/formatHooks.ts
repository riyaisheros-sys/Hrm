import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import { EMPTY_FORMAT, type DocumentFormat } from '@/lib/companyDocument'

// document_format is newer than the generated types.
const formatTable = () => supabase.from('document_format' as 'companies')

/** The company letter format; falls back to the company name until it is set. */
export function useDocumentFormat() {
  return useQuery({
    queryKey: ['document-format'],
    staleTime: 300_000,
    queryFn: async (): Promise<DocumentFormat & { saved: boolean; supported: boolean }> => {
      const [fmt, company] = await Promise.all([
        formatTable()
          .select('*')
          .eq('id' as 'name', true as unknown as string)
          .maybeSingle(),
        supabase.from('companies').select('name').order('created_at').limit(1),
      ])
      const companyName = company.data?.[0]?.name ?? ''
      if (fmt.error || !fmt.data)
        return {
          ...EMPTY_FORMAT,
          company_name: companyName,
          saved: false,
          supported: !fmt.error,
        }
      const row = fmt.data as unknown as Partial<DocumentFormat>
      const merged = { ...EMPTY_FORMAT }
      for (const key of Object.keys(EMPTY_FORMAT) as (keyof DocumentFormat)[])
        merged[key] = typeof row[key] === 'string' ? (row[key] as string) : ''
      return {
        ...merged,
        company_name: merged.company_name || companyName,
        saved: true,
        supported: true,
      }
    },
  })
}

export function useSaveDocumentFormat() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (value: DocumentFormat) => {
      // Only the format's own fields (the loaded value also carries flags).
      const row: Record<string, unknown> = { id: true, updated_by: user?.id ?? null }
      for (const key of Object.keys(EMPTY_FORMAT) as (keyof DocumentFormat)[])
        row[key] = (value[key] ?? '').trim()
      const { data, error } = await formatTable()
        .upsert(row as never)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change the document format')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['document-format'] }),
  })
}
