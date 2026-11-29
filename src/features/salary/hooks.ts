import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import type { Tables } from '@/types/database.types'

export type PayslipTemplate = Tables<'payslip_templates'>

export function usePayslipTemplates() {
  return useQuery({
    queryKey: ['payslip-templates'],
    queryFn: async () => {
      const { data, error } = await supabase.from('payslip_templates').select('*').order('name')
      if (error) throw error
      return data
    },
  })
}

export function useSavePayslipTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (
      input: Omit<PayslipTemplate, 'id' | 'created_at' | 'updated_at'> & { id?: string },
    ) => {
      const { id, ...values } = input
      if (!values.name.trim()) throw new Error('Template name is required')
      if (values.is_default)
        await supabase
          .from('payslip_templates')
          .update({ is_default: false })
          .neq('id', id ?? '')
      const { data, error } = id
        ? await supabase.from('payslip_templates').update(values).eq('id', id).select('id')
        : await supabase.from('payslip_templates').insert(values).select('id')
      if (error) {
        if (error.code === '23505') throw new Error('A template with this name already exists')
        throw error
      }
      if (!data?.length) throw new Error('Not allowed to save this template')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payslip-templates'] }),
  })
}

/** Delete a payslip template. The last one is kept so payslips always have a format. */
export function useDeletePayslipTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { count, error: countError } = await supabase
        .from('payslip_templates')
        .select('id', { count: 'exact', head: true })
      if (countError) throw countError
      if ((count ?? 0) <= 1) throw new Error('Keep at least one payslip template')
      const { data, error } = await supabase
        .from('payslip_templates')
        .delete()
        .eq('id', id)
        .select('id, is_default')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this template')
      // The default went away: promote another template so one stays default.
      if (data[0].is_default) {
        const { data: next } = await supabase
          .from('payslip_templates')
          .select('id')
          .order('name')
          .limit(1)
        if (next?.[0])
          await supabase.from('payslip_templates').update({ is_default: true }).eq('id', next[0].id)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payslip-templates'] }),
  })
}

export type SalaryRun = Tables<'salary_runs'>
export type SalaryAdjustment = Tables<'salary_adjustments'>

export interface SalaryComponent {
  label: string
  kind: 'earning' | 'deduction'
  amount: number
}

/** Parse the stored jsonb components into a typed, defensive array. */
export function parseComponents(raw: unknown): SalaryComponent[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
    .map((c) => ({
      label: String(c.label ?? ''),
      kind: c.kind === 'deduction' ? 'deduction' : 'earning',
      amount: Number(c.amount ?? 0),
    }))
}

export function useSalaryProfile(userId: string | null) {
  return useQuery({
    queryKey: ['salary-profile', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_profiles')
        .select('*')
        .eq('user_id', userId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useUpsertSalaryProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { userId: string; components: SalaryComponent[] }) => {
      // monthly_ctc (the figure the payroll engine prorates) = sum of earnings.
      const monthlyCtc = args.components
        .filter((c) => c.kind === 'earning')
        .reduce((s, c) => s + Number(c.amount || 0), 0)
      const { error } = await supabase.from('salary_profiles').upsert(
        {
          user_id: args.userId,
          monthly_ctc: monthlyCtc,
          components: args.components as unknown as Tables<'salary_profiles'>['components'],
        },
        { onConflict: 'user_id' },
      )
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salary-profile'] }),
  })
}

export type SalaryPolicy = Tables<'salary_policy'>

/** The single org-wide salary policy row (rates, factors, switches). */
export function useSalaryPolicy() {
  return useQuery({
    queryKey: ['salary-policy'],
    queryFn: async () => {
      const { data, error } = await supabase.from('salary_policy').select('*').maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useUpdateSalaryPolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<SalaryPolicy>) => {
      const { data, error } = await supabase
        .from('salary_policy')
        .update(patch)
        .eq('id', true)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change the salary policy')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salary-policy'] }),
  })
}

export function useAdjustments(userId: string | null, periodMonth: string) {
  return useQuery({
    queryKey: ['salary-adjustments', userId, periodMonth],
    enabled: !!userId && !!periodMonth,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_adjustments')
        .select('*')
        .eq('user_id', userId!)
        .eq('period_month', periodMonth)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useAddAdjustment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: {
      userId: string
      periodMonth: string
      kind: 'incentive' | 'penalty' | 'increment'
      amount: number
      note?: string
    }) => {
      const { error } = await supabase.from('salary_adjustments').insert({
        user_id: args.userId,
        period_month: args.periodMonth,
        kind: args.kind,
        amount: args.amount,
        note: args.note || null,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salary-adjustments'] }),
  })
}

export function useUpdateAdjustment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: {
      id: string
      kind: 'incentive' | 'penalty' | 'increment'
      amount: number
      note?: string
    }) => {
      const { data, error } = await supabase
        .from('salary_adjustments')
        .update({ kind: args.kind, amount: args.amount, note: args.note || null })
        .eq('id', args.id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to edit this adjustment')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salary-adjustments'] }),
  })
}

export function useDeleteAdjustment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('salary_adjustments')
        .delete()
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to delete this adjustment')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['salary-adjustments'] }),
  })
}

/** The stored payslip for one employee and month (null until computed). */
export function useSalaryRun(userId: string | null, month: string) {
  return useQuery({
    queryKey: ['salary-runs', 'one', userId, month],
    enabled: !!userId && !!month,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_runs')
        .select('*')
        .eq('user_id', userId!)
        .eq('period_month', `${month}-01`)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useComputeSalary() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { userId: string; month: string; overwriteManual?: boolean }) => {
      const { data, error } = await supabase.functions.invoke('calculate-salary', { body: args })
      if (error) throw error
      return (data as { run: SalaryRun }).run
    },
    onSuccess: (run, args) => {
      qc.setQueryData(['salary-runs', 'one', args.userId, args.month], run)
      qc.invalidateQueries({ queryKey: ['salary-runs'] })
    },
  })
}

/** Private pay details printed on the slip. */
export interface PayDetails {
  user_id: string
  date_of_joining: string | null
  pan: string | null
  uan: string | null
  pf_no: string | null
  esi_no: string | null
  bank_name: string | null
  bank_account: string | null
  ifsc: string | null
}
const payDetails = () => supabase.from('employee_pay_details' as 'assets')

/** `supported` is false until the payslip-format database update is applied. */
export function usePayDetails(userId: string | null) {
  return useQuery({
    queryKey: ['pay-details', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await payDetails()
        .select('*')
        .eq('user_id' as 'id', userId!)
        .maybeSingle()
      if (error) {
        if (['42P01', 'PGRST205'].includes(error.code)) return { supported: false, details: null }
        throw error
      }
      return { supported: true, details: data as unknown as PayDetails | null }
    },
  })
}

export function useSavePayDetails() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: PayDetails) => {
      const { data, error } = await payDetails()
        .upsert(input as never, { onConflict: 'user_id' })
        .select('user_id' as 'id')
      if (error) throw error
      if (!data?.length) throw new Error('Not allowed to change pay details')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pay-details'] }),
  })
}

/** Company and department names for the slip. */
export function useSlipNames() {
  return useQuery({
    queryKey: ['slip-names'],
    staleTime: 300_000,
    queryFn: async () => {
      const [companies, departments] = await Promise.all([
        supabase.from('companies').select('name').order('created_at').limit(1),
        supabase.from('departments').select('id,name'),
      ])
      return {
        company: companies.data?.[0]?.name ?? '',
        departments: new Map((departments.data ?? []).map((d) => [d.id, d.name])),
      }
    },
  })
}

/** Columns added on 30 Nov, not in the generated types yet. */
export const isManualRun = (run: SalaryRun) =>
  !!(run as unknown as { is_manual?: boolean }).is_manual
export const threeQuarterDays = (run: SalaryRun) =>
  Number((run as unknown as { three_quarter_days?: number }).three_quarter_days ?? 0)
/** False until the database update that allows editing payslips is applied. */
export const canEditRuns = (run: SalaryRun) => 'is_manual' in run

export function useEditSalaryRun() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { run: SalaryRun; values: Record<string, number>; reason: string }) => {
      const { error } = await supabase.rpc('edit_salary_run' as never, {
        p_run: input.run.id,
        p_values: input.values,
        p_reason: input.reason,
      } as never)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salary-runs'] })
      qc.invalidateQueries({ queryKey: ['salary-run-history'] })
    },
  })
}

export interface SalaryRunChange {
  id: string
  action: 'edit' | 'compute'
  reason: string | null
  before_data: Record<string, unknown>
  after_data: Record<string, unknown>
  changed_by: string | null
  changed_at: string
}

export function useSalaryRunHistory(runId: string) {
  return useQuery({
    queryKey: ['salary-run-history', runId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_run_history' as 'assets')
        .select('*')
        .eq('run_id' as 'id', runId)
        .order('changed_at' as 'created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as unknown as SalaryRunChange[]
    },
  })
}

export interface FnfSettlement {
  final_salary: number
  leave_encashment: number
  dues: number
  net_payable: number
  last_working_date: string
}

export function useComputeFnf() {
  return useMutation({
    mutationFn: async (args: { userId: string; lastWorkingDate: string }) => {
      const { data, error } = await supabase.functions.invoke('full-final-settlement', {
        body: args,
      })
      if (error) throw error
      return (data as { settlement: FnfSettlement }).settlement
    },
  })
}

export function useMySalaryRuns() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['salary-runs', 'mine', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('salary_runs')
        .select('*')
        .eq('user_id', user!.id)
        .order('period_month', { ascending: false })
      if (error) throw error
      return data
    },
  })
}
