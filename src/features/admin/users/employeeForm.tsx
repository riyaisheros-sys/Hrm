import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { EmployeePersonal, UserRow } from './hooks'

/** A titled block of the employee form, two columns on wide screens. */
export function FormSection({
  title,
  children,
  testid,
}: {
  title: string
  children: ReactNode
  testid?: string
}) {
  return (
    <section className="border-b border-slate-200 py-6 last:border-b-0" data-testid={testid}>
      <h2 className="text-brand-700 mb-4 text-lg font-semibold">{title}</h2>
      <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">{children}</div>
    </section>
  )
}

/** Label on the left, field on the right (stacked on small screens). */
export function FormRow({
  label,
  htmlFor,
  required,
  full,
  hint,
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  /** Use the whole width of the section. */
  full?: boolean
  hint?: string
  children: ReactNode
}) {
  return (
    <div className={cn('grid items-start gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_1fr]', full && 'lg:col-span-2')}>
      <label htmlFor={htmlFor} className="pt-2 text-sm font-medium text-slate-600">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      <div className="min-w-0">
        {children}
        {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  )
}

/** Small radio group, e.g. gender or work experience. */
export function RadioGroup({
  name,
  value,
  options,
  onChange,
}: {
  name: string
  value: string
  options: ReadonlyArray<readonly [string, string]>
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 pt-2">
      {options.map(([v, label]) => (
        <label key={v} className="flex items-center gap-1.5 text-sm text-slate-700">
          <input
            type="radio"
            name={name}
            value={v}
            className="accent-brand-600"
            data-testid={`${name}-${v}`}
            checked={value === v}
            onChange={() => onChange(v)}
          />
          {label}
        </label>
      ))}
    </div>
  )
}

export const EMPLOYEE_TYPES = [
  ['full_time', 'Full-time'],
  ['part_time', 'Part-time'],
  ['intern', 'Intern'],
  ['probation', 'Probation'],
  ['contract', 'Contract'],
  ['consultant', 'Consultant'],
] as const
export const GENDERS = [
  ['male', 'Male'],
  ['female', 'Female'],
  ['other', 'Other'],
] as const
export const MARITAL = [
  ['single', 'Single'],
  ['married', 'Married'],
  ['divorced', 'Divorced'],
  ['widowed', 'Widowed'],
] as const
export const EXPERIENCE = [
  ['fresher', 'Fresher'],
  ['experienced', 'Experienced'],
] as const

/** Work fields on the profile plus the private personal details, as strings. */
export interface EmployeeExtra {
  phone: string
  employee_type: string
  work_location: string
  date_of_joining: string
  work_experience: string
  gender: string
  date_of_birth: string
  marital_status: string
  personal_email: string
  present_address: string
  permanent_address: string
  emergency_contact_name: string
  emergency_contact_phone: string
}

export const WORK_KEYS = ['phone', 'employee_type', 'work_location', 'date_of_joining', 'work_experience'] as const
export const PERSONAL_KEYS = [
  'gender',
  'date_of_birth',
  'marital_status',
  'personal_email',
  'present_address',
  'permanent_address',
  'emergency_contact_name',
  'emergency_contact_phone',
] as const

export function extraFrom(user: Partial<UserRow> | null, personal: EmployeePersonal | null): EmployeeExtra {
  const u = (user ?? {}) as Record<string, unknown>
  const p = (personal ?? {}) as Record<string, unknown>
  const str = (v: unknown) => (v == null ? '' : String(v))
  return {
    ...(Object.fromEntries(WORK_KEYS.map((k) => [k, str(u[k])])) as Record<(typeof WORK_KEYS)[number], string>),
    ...(Object.fromEntries(PERSONAL_KEYS.map((k) => [k, str(p[k])])) as Record<(typeof PERSONAL_KEYS)[number], string>),
  }
}

/** Only the fields that changed, blanks as null. */
export function changedFields<K extends keyof EmployeeExtra>(
  keys: readonly K[],
  before: EmployeeExtra,
  after: EmployeeExtra,
): Partial<Record<K, string | null>> {
  const out: Partial<Record<K, string | null>> = {}
  for (const k of keys)
    if (after[k].trim() !== before[k].trim()) out[k] = after[k].trim() || null
  return out
}

export const personalValues = (e: EmployeeExtra): EmployeePersonal =>
  Object.fromEntries(PERSONAL_KEYS.map((k) => [k, e[k].trim() || null])) as unknown as EmployeePersonal
