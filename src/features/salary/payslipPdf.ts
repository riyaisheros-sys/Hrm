import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  isManualRun,
  threeQuarterDays,
  type PayDetails,
  type SalaryComponent,
  type SalaryRun,
} from './hooks'
import { formatDate } from '@/lib/format'
import {
  earningLines,
  lopDays,
  maskAccount,
  payslipSettings,
  PAYSLIP_FIELDS,
  rupeesInWords,
} from './payslipData'

const num = (value: unknown) => Number(value ?? 0) || 0
/** Whole rupees with Indian grouping; the column heading carries the unit. */
const amt = (value: unknown) => Math.round(num(value)).toLocaleString('en-IN')

/** The body a template starts with; the slip's tables already say all of it. */
export const DEFAULT_BODY =
  'Pay period: {{month}}\nGross: {{gross}}\nNet: {{net}}\nEarnings: {{earnings}}\nDeductions: {{deductions}}'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export const monthName = (periodMonth: string) => {
  const [y, m] = periodMonth.slice(0, 7).split('-').map(Number)
  return `${MONTHS[(m || 1) - 1]} ${y}`
}

async function loadLogo(url: string): Promise<string | null> {
  try {
    const blob = await fetch(url).then((r) => r.blob())
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null // a blocked logo never stops the download
  }
}

export interface PayslipInput {
  run: SalaryRun
  employee: {
    name: string
    code?: string | null
    designation?: string | null
    department?: string | null
    /** From the employee record; used when pay details have no joining date. */
    date_of_joining?: string | null
  }
  pay?: PayDetails | null
  components?: SalaryComponent[]
  companyName?: string | null
  template?: {
    letterhead?: string | null
    logo_url?: string | null
    footer?: string | null
    body_template?: string | null
    settings?: unknown
  } | null
}

type Table = { lastAutoTable: { finalY: number } }
const endOf = (doc: jsPDF) => (doc as unknown as Table).lastAutoTable.finalY

/**
 * The standard corporate salary slip: company header, employee summary,
 * earnings (monthly and earned) beside deductions, net pay in figures and
 * words. Which fields and sections show comes from the payslip template.
 */
export async function buildPayslip(input: PayslipInput): Promise<jsPDF> {
  const { run, employee, template, pay } = input
  const b = (run.breakdown ?? {}) as Record<string, unknown>
  const cfg = payslipSettings(template?.settings, input.companyName ?? '')
  const month = monthName(String(run.period_month))
  const accent = [1, 3, 5].map((i) => parseInt(cfg.accent.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ]
  const line: [number, number, number] = [203, 213, 225]
  const L = 14
  const R = 196
  const doc = new jsPDF()

  // Header -------------------------------------------------------------------
  let x = L
  const logo = template?.logo_url ? await loadLogo(template.logo_url) : null
  if (logo) {
    try {
      const p = doc.getImageProperties(logo)
      const k = Math.min(30 / p.width, 18 / p.height)
      doc.addImage(logo, L, 12, p.width * k, p.height * k)
      x = L + p.width * k + 5
    } catch {
      // not an image the PDF can hold: leave the logo out
    }
  }
  doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(15, 23, 42)
  const nameLines = (
    doc.splitTextToSize(cfg.company_name || 'Salary Slip', R - 46 - x) as string[]
  ).slice(0, 2)
  doc.text(nameLines, x, 18)
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100)
  let hy = 23 + (nameLines.length - 1) * 5.5
  const tagline = template?.letterhead?.trim()
  const address = [
    ...(tagline && !/^salary slip$/i.test(tagline) ? [tagline] : []),
    ...cfg.company_address.split('\n'),
  ]
    .map((v) => v.trim())
    .filter(Boolean)
  for (const part of doc.splitTextToSize(address.join('\n'), R - 46 - x) as string[]) {
    if (!part || hy > 44) continue
    doc.text(part, x, hy)
    hy += 4
  }
  doc.setFontSize(8.5).setTextColor(100).text('Payslip for the month of', R, 17, { align: 'right' })
  doc
    .setFont('helvetica', 'bold')
    .setFontSize(12)
    .setTextColor(...accent)
  doc.text(month, R, 23, { align: 'right' })
  let y = Math.max(hy, 33)
  doc
    .setDrawColor(...accent)
    .setLineWidth(0.6)
    .line(L, y, R, y)

  // Employee summary -----------------------------------------------------------
  const value: Record<string, string | null | undefined> = {
    code: employee.code,
    designation: employee.designation,
    department: employee.department,
    date_of_joining:
      (pay?.date_of_joining ?? employee.date_of_joining)
        ? formatDate(pay?.date_of_joining ?? employee.date_of_joining)
        : null,
    pan: pay?.pan,
    uan: pay?.uan,
    pf_no: pay?.pf_no,
    esi_no: pay?.esi_no,
    bank_name: pay?.bank_name,
    bank_account: pay?.bank_account
      ? cfg.sections.mask_account
        ? maskAccount(pay.bank_account)
        : pay.bank_account
      : null,
    ifsc: pay?.ifsc,
  }
  const complete =
    !b.countedUpTo || Number(String(b.countedUpTo).slice(8, 10)) === num(b.daysInMonth)
  const lop = lopDays(b)
  const facts: Array<[string, string]> = [
    ['Employee name', employee.name],
    ...PAYSLIP_FIELDS.filter(([key]) => cfg.fields[key]).map(
      ([key, label]) => [label, value[key] || '-'] as [string, string],
    ),
    ...(num(b.daysInMonth)
      ? [
          ['Days in month', String(b.dayBasis === 'fixed_30' ? 30 : num(b.daysInMonth))] as [
            string,
            string,
          ],
        ]
      : []),
    [
      complete ? 'Paid days' : `Paid days (to ${formatDate(String(b.countedUpTo))})`,
      String(num(b.paidUnits)),
    ],
    ...(lop === null ? [] : [['Loss of pay days', String(lop)] as [string, string]]),
  ]
  const half = Math.ceil(facts.length / 2)
  autoTable(doc, {
    startY: y + 4,
    margin: { left: L, right: 14 },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: line, lineWidth: 0.1, textColor: 30 },
    columnStyles: {
      0: { cellWidth: 38, textColor: 100 },
      1: { cellWidth: 53, fontStyle: 'bold' },
      2: { cellWidth: 38, textColor: 100 },
      3: { cellWidth: 53, fontStyle: 'bold' },
    },
    body: Array.from({ length: half }, (_, i) => [...facts[i], ...(facts[i + half] ?? ['', ''])]),
  })

  // Earnings beside deductions -----------------------------------------------------
  const earnings = earningLines({
    baseEarned: num(run.base_earned),
    monthlySalary: num(b.monthlyCtc),
    components: input.components ?? [],
    overtime: num(run.overtime_pay),
    incentives: num(run.incentives),
    increments: num(run.increments),
  })
  const deductions = (
    [
      ['Provident fund (PF)', run.pf],
      ['ESIC', run.esic],
      ['Professional tax', run.professional_tax],
      ['Income tax (TDS)', run.tds],
      ['Penalties', run.penalties],
    ] as Array<[string, unknown]>
  ).filter(([, v]) => Math.round(num(v)) !== 0)
  const totalDeductions = deductions.reduce((s, [, v]) => s + Math.round(num(v)), 0)
  const showMonthly = cfg.sections.monthly_column && earnings.some((e) => e.monthly !== null)
  const rows = Math.max(earnings.length, deductions.length, 4)
  const top = endOf(doc) + 5
  const tableStyle = {
    theme: 'grid' as const,
    startY: top,
    styles: { fontSize: 9, cellPadding: 1.9, lineColor: line, lineWidth: 0.1, textColor: 30 },
    headStyles: { fillColor: accent, textColor: 255, fontStyle: 'bold' as const },
    footStyles: {
      fillColor: [241, 245, 249] as [number, number, number],
      textColor: 20,
      fontStyle: 'bold' as const,
    },
  }
  const right = { halign: 'right' as const }
  const pageBefore = doc.getNumberOfPages()
  autoTable(doc, {
    ...tableStyle,
    margin: { left: L, right: 91 },
    head: [
      [
        'Earnings',
        ...(showMonthly ? [{ content: 'Monthly (Rs.)', styles: right }] : []),
        { content: 'Earned (Rs.)', styles: right },
      ],
    ],
    body: Array.from({ length: rows }, (_, i) => {
      const e = earnings[i]
      return [
        e?.label ?? ' ',
        ...(showMonthly ? [e?.monthly != null ? amt(e.monthly) : ''] : []),
        e ? amt(e.earned) : '',
      ]
    }),
    foot: [
      ['Gross earnings', ...(showMonthly ? [''] : []), { content: amt(run.gross), styles: right }],
    ],
    columnStyles: showMonthly ? { 1: right, 2: right } : { 1: right },
  })
  const leftEnd = endOf(doc)
  doc.setPage(pageBefore)
  autoTable(doc, {
    ...tableStyle,
    margin: { left: 119, right: 14 },
    head: [['Deductions', { content: 'Amount (Rs.)', styles: right }]],
    body: Array.from({ length: rows }, (_, i) =>
      deductions[i] ? [deductions[i][0], amt(deductions[i][1])] : [' ', ''],
    ),
    foot: [['Total deductions', { content: amt(totalDeductions), styles: right }]],
    columnStyles: { 1: right },
  })
  y = Math.max(leftEnd, endOf(doc)) + 6
  const room = (need: number) => {
    if (y + need > 272) {
      doc.addPage()
      y = 20
    }
  }

  // Net pay ----------------------------------------------------------------------
  room(20)
  const boxH = cfg.sections.words ? 17 : 11
  doc
    .setFillColor(248, 250, 252)
    .setDrawColor(...accent)
    .setLineWidth(0.4)
    .rect(L, y, R - L, boxH, 'FD')
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(15, 23, 42)
  doc.text('Net pay (gross earnings - total deductions)', L + 4, y + 7)
  doc
    .setFontSize(13)
    .setTextColor(...accent)
    .text(`Rs. ${amt(run.net)}`, R - 4, y + 7, { align: 'right' })
  if (cfg.sections.words) {
    doc.setFont('helvetica', 'italic').setFontSize(9).setTextColor(80)
    doc.text(rupeesInWords(num(run.net)), L + 4, y + 13)
  }
  y += boxH + 6

  if (cfg.sections.attendance) {
    room(16)
    const cells: Array<[string, string]> = [
      ['Present', String(num(run.present_days))],
      ['Quarter leave', String(threeQuarterDays(run))],
      ['Half day', String(num(run.half_days))],
      ['Quarter day', String(num(run.quarter_days))],
      ['Paid leave', String(num(run.paid_leave_days))],
      ['Sundays', String(num(b.sundays))],
      ['Holidays', String(num(b.holidays))],
    ]
    autoTable(doc, {
      startY: y,
      margin: { left: L, right: 14 },
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 1.6,
        halign: 'center',
        lineColor: line,
        lineWidth: 0.1,
        textColor: 30,
      },
      headStyles: { fillColor: [241, 245, 249], textColor: 90, fontStyle: 'normal' },
      head: [cells.map(([k]) => k)],
      body: [cells.map(([, v]) => v)],
    })
    y = endOf(doc) + 7
  }

  const paragraph = (text: string) => {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70)
    for (const part of doc.splitTextToSize(text, R - L) as string[]) {
      room(5)
      doc.text(part, L, y)
      y += 4.6
    }
    y += 2
  }
  // The template's own wording, when it was customised.
  const custom = template?.body_template?.trim()
  if (custom && custom !== DEFAULT_BODY) {
    paragraph(
      custom
        .replaceAll('{{month}}', month)
        .replaceAll('{{gross}}', `Rs. ${amt(run.gross)}`)
        .replaceAll('{{net}}', `Rs. ${amt(run.net)}`)
        .replaceAll(
          '{{earnings}}',
          earnings.map((e) => `${e.label} Rs. ${amt(e.earned)}`).join(', '),
        )
        .replaceAll(
          '{{deductions}}',
          deductions.map(([k, v]) => `${k} Rs. ${amt(v)}`).join(', ') || 'none',
        ),
    )
  }
  if (cfg.sections.calculation && num(b.version) >= 2 && !isManualRun(run)) {
    const days =
      b.dayBasis === 'working_days'
        ? 'working days'
        : b.dayBasis === 'fixed_30'
          ? 'days (fixed)'
          : 'days in the month'
    paragraph(
      `Base pay = monthly salary Rs. ${amt(b.monthlyCtc)} / ${num(b.divisor)} ${days} x ${num(b.paidUnits)} paid days = Rs. ${amt(run.base_earned)}.`,
    )
  }
  if (cfg.sections.signature) {
    const hasArt = !!(cfg.signature_image || cfg.seal_image)
    room(hasArt ? 46 : 26)
    y += hasArt ? 30 : 16
    // Company seal to the left of the signature, both sitting on the line.
    const place = (img: string, right: number, maxW: number, maxH: number) => {
      try {
        const p = doc.getImageProperties(img)
        const k = Math.min(maxW / p.width, maxH / p.height)
        const w = p.width * k
        const h = p.height * k
        doc.addImage(img, right - w, y - h - 1, w, h)
      } catch {
        // not an image the PDF can hold: leave it out
      }
    }
    if (cfg.seal_image) place(cfg.seal_image, 140, 28, 28)
    if (cfg.signature_image) place(cfg.signature_image, R, 50, 20)
    doc.setDrawColor(150).setLineWidth(0.2).line(150, y, R, y)
    doc.setFontSize(8.5).setTextColor(90)
    let ly = y + 5
    if (cfg.signatory_name) {
      doc
        .setFont('helvetica', 'bold')
        .setTextColor(40)
        .text(cfg.signatory_name, R, ly, { align: 'right' })
      doc.setFont('helvetica', 'normal').setTextColor(90)
      ly += 4.5
    }
    doc.text(cfg.signatory_title || 'Authorised signatory', R, ly, { align: 'right' })
    if (cfg.signature_image) {
      doc
        .setFontSize(7)
        .setTextColor(130)
        .text('Digitally signed', R, ly + 4, { align: 'right' })
    }
  }

  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(130)
    if (template?.footer)
      doc.text(doc.splitTextToSize(template.footer, 170) as string[], 105, 281, { align: 'center' })
    if (!cfg.sections.signature)
      doc.text('This is a system-generated payslip and does not require a signature.', 105, 290, {
        align: 'center',
      })
  }
  return doc
}

export async function downloadPayslip(input: PayslipInput) {
  const doc = await buildPayslip(input)
  const who = input.employee.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  doc.save(`payslip-${String(input.run.period_month).slice(0, 7)}-${who}.pdf`)
}

/** Opens the slip in a new tab without saving it. */
export async function previewPayslip(input: PayslipInput) {
  // Opened before the work starts, so the browser doesn't block it.
  const tab = window.open('', '_blank')
  try {
    const url = URL.createObjectURL((await buildPayslip(input)).output('blob'))
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    tab?.close()
    throw error
  }
}
