import { jsPDF } from 'jspdf'
import { formatDate } from '@/lib/format'

export interface CertificateInput {
  companyName: string
  employeeName: string
  employeeCode?: string | null
  trainingTitle: string
  category?: string | null
  completedOn?: string | null
  issuedOn: string
  certificateNo: string
  score?: number | null
  result?: string | null
}

/** A one-page landscape certificate of completion, as a PDF file. */
export function buildCertificatePdf(input: CertificateInput): File {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const W = 297
  const H = 210
  const mid = W / 2

  doc.setDrawColor(30, 64, 175)
  doc.setLineWidth(1.6)
  doc.rect(10, 10, W - 20, H - 20)
  doc.setLineWidth(0.4)
  doc.rect(14, 14, W - 28, H - 28)

  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(input.companyName || 'Company', mid, 32, { align: 'center' })

  doc.setTextColor(30, 64, 175)
  doc.setFontSize(30)
  doc.text('Certificate of Completion', mid, 54, { align: 'center' })

  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(13)
  doc.text('This is to certify that', mid, 74, { align: 'center' })

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(24)
  doc.text(input.employeeName, mid, 90, { align: 'center' })
  if (input.employeeCode) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)
    doc.setTextColor(100, 116, 139)
    doc.text(`Employee code: ${input.employeeCode}`, mid, 98, { align: 'center' })
  }

  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(13)
  doc.text('has successfully completed the training', mid, 112, { align: 'center' })

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  const titleLines = doc.splitTextToSize(input.trainingTitle, 220) as string[]
  doc.text(titleLines, mid, 126, { align: 'center' })

  const details = [
    input.category ? `Category: ${input.category}` : '',
    input.completedOn ? `Completed on ${formatDate(input.completedOn)}` : '',
    input.score != null ? `Score: ${input.score}` : '',
    input.result ? `Result: ${input.result}` : '',
  ].filter(Boolean)
  if (details.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)
    doc.setTextColor(71, 85, 105)
    doc.text(details.join('   ·   '), mid, 126 + titleLines.length * 8 + 4, { align: 'center' })
  }

  doc.setFontSize(11)
  doc.setTextColor(15, 23, 42)
  doc.text(`Issue date: ${formatDate(input.issuedOn)}`, 30, 176)
  doc.text(`Certificate no: ${input.certificateNo}`, 30, 183)
  doc.setDrawColor(148, 163, 184)
  doc.setLineWidth(0.3)
  doc.line(W - 100, 176, W - 30, 176)
  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  doc.text('Authorised signatory', W - 65, 182, { align: 'center' })

  const safe = input.trainingTitle.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  const blob = doc.output('blob')
  return new File([blob], `certificate-${safe || 'training'}.pdf`, { type: 'application/pdf' })
}

/** A readable certificate number, e.g. TRN-2026-4F9A2C. */
export function newCertificateNo(issuedOn: string) {
  const year = issuedOn.slice(0, 4) || String(new Date().getFullYear())
  return `TRN-${year}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`
}
