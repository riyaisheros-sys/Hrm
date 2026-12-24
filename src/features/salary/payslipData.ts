import type { SalaryComponent } from './hooks'

const num = (v: unknown) => Number(v ?? 0) || 0

/** Everything about a slip's format that an admin can change. */
export interface PayslipSettings {
  company_name: string
  company_address: string
  accent: string
  /** Digital signature and company seal (PNG data URLs), shown with the signature block. */
  signature_image: string
  seal_image: string
  signatory_name: string
  signatory_title: string
  fields: Record<PayslipField, boolean>
  sections: Record<PayslipSection, boolean>
}

export const PAYSLIP_FIELDS = [
  ['code', 'Employee code'],
  ['designation', 'Designation'],
  ['department', 'Department'],
  ['date_of_joining', 'Date of joining'],
  ['pan', 'PAN'],
  ['uan', 'UAN'],
  ['pf_no', 'PF number'],
  ['esi_no', 'ESI number'],
  ['bank_name', 'Bank name'],
  ['bank_account', 'Bank account'],
  ['ifsc', 'IFSC'],
] as const
export type PayslipField = (typeof PAYSLIP_FIELDS)[number][0]

export const PAYSLIP_SECTIONS = [
  ['monthly_column', 'Monthly amount column'],
  ['attendance', 'Attendance summary'],
  ['words', 'Net pay in words'],
  ['calculation', 'How it was calculated'],
  ['mask_account', 'Show only the last 4 digits of the bank account'],
  ['signature', 'Signature block (signature, seal and signatory)'],
] as const
export type PayslipSection = (typeof PAYSLIP_SECTIONS)[number][0]

const OFF_BY_DEFAULT = new Set<string>(['pf_no', 'esi_no', 'ifsc', 'calculation', 'signature'])

const isImageData = (v: unknown): v is string =>
  typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v)

/** Saved settings with every missing value filled in. */
export function payslipSettings(raw: unknown, companyName = ''): PayslipSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<PayslipSettings>
  const pick = <K extends string>(
    list: ReadonlyArray<readonly [K, string]>,
    saved?: Partial<Record<K, boolean>>,
  ) =>
    Object.fromEntries(
      list.map(([key]) => [key, saved?.[key] ?? !OFF_BY_DEFAULT.has(key)]),
    ) as Record<K, boolean>
  return {
    company_name: s.company_name || companyName,
    company_address: s.company_address ?? '',
    accent: /^#[0-9a-f]{6}$/i.test(s.accent ?? '') ? s.accent! : '#1e3a8a',
    signature_image: isImageData(s.signature_image) ? s.signature_image! : '',
    seal_image: isImageData(s.seal_image) ? s.seal_image! : '',
    signatory_name: s.signatory_name ?? '',
    signatory_title: s.signatory_title ?? '',
    fields: pick(PAYSLIP_FIELDS, s.fields),
    sections: pick(PAYSLIP_SECTIONS, s.sections),
  }
}

export interface EarningLine {
  label: string
  monthly: number | null
  earned: number
}

/**
 * Base pay split over the salary heads (Basic, HRA, …) in proportion, in whole
 * rupees that add up exactly. When the heads no longer match the salary this
 * payslip was computed with, the base shows as one line instead.
 */
export function earningLines(input: {
  baseEarned: number
  monthlySalary: number
  components: SalaryComponent[]
  overtime: number
  incentives: number
  increments: number
}): EarningLine[] {
  const heads = input.components.filter((c) => c.kind === 'earning' && num(c.amount) > 0)
  const total = heads.reduce((s, c) => s + num(c.amount), 0)
  const lines: EarningLine[] = []
  if (heads.length && total > 0 && Math.round(total) === Math.round(input.monthlySalary)) {
    // Largest remainders get the leftover rupees, so no head drifts.
    const exact = heads.map((c) => (input.baseEarned * num(c.amount)) / total)
    const whole = exact.map(Math.floor)
    let left = Math.round(input.baseEarned) - whole.reduce((s, v) => s + v, 0)
    const order = exact.map((v, i) => [v - whole[i], i] as const).sort((a, b) => b[0] - a[0])
    for (let k = 0; left > 0 && k < order.length; k++, left--) whole[order[k][1]]++
    heads.forEach((c, i) =>
      lines.push({ label: c.label, monthly: Math.round(num(c.amount)), earned: whole[i] }),
    )
  } else {
    lines.push({
      label: 'Basic salary',
      monthly: input.monthlySalary > 0 ? Math.round(input.monthlySalary) : null,
      earned: Math.round(input.baseEarned),
    })
  }
  for (const [label, amount] of [
    ['Overtime', input.overtime],
    ['Incentives', input.incentives],
    ['Increments', input.increments],
  ] as const)
    if (Math.round(amount) !== 0) lines.push({ label, monthly: null, earned: Math.round(amount) })
  return lines
}

/** Loss-of-pay days among the days counted so far; null for older payslips. */
export function lopDays(breakdown: Record<string, unknown>): number | null {
  if (num(breakdown.version) < 3 || !breakdown.countedUpTo) return null
  const counted = Number(String(breakdown.countedUpTo).slice(8, 10))
  const complete = counted === num(breakdown.daysInMonth)
  const span = complete && breakdown.dayBasis === 'fixed_30' ? 30 : counted
  const days = span - (breakdown.inProgressDate ? 1 : 0) - num(breakdown.paidUnits)
  return Math.max(0, Math.round(days * 100) / 100)
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const below100 = (n: number): string =>
  n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`

/** Rupees in words, Indian system (lakh, crore). */
export function rupeesInWords(amount: number): string {
  const n = Math.abs(Math.round(amount))
  if (n === 0) return 'Rupees Zero Only'
  const say = (v: number): string => {
    if (v >= 10_000_000)
      return `${say(Math.floor(v / 10_000_000))} Crore ${say(v % 10_000_000)}`.trim()
    if (v >= 100_000) return `${below100(Math.floor(v / 100_000))} Lakh ${say(v % 100_000)}`.trim()
    if (v >= 1000) return `${below100(Math.floor(v / 1000))} Thousand ${say(v % 1000)}`.trim()
    if (v >= 100) return `${ONES[Math.floor(v / 100)]} Hundred ${say(v % 100)}`.trim()
    return below100(v)
  }
  return `${amount < 0 ? 'Minus ' : ''}Rupees ${say(n)} Only`
}

export const maskAccount = (account: string) =>
  account.length > 4 ? `${'X'.repeat(account.length - 4)}${account.slice(-4)}` : account
