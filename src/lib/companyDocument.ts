import { jsPDF } from 'jspdf'

/** The company's letter format, used by every generated document. */
export interface DocumentFormat {
  company_name: string
  letterhead: string
  logo: string
  footer: string
  signatory_name: string
  signatory_title: string
  signature_image: string
  seal_image: string
  ref_prefix: string
}

export const EMPTY_FORMAT: DocumentFormat = {
  company_name: '',
  letterhead: '',
  logo: '',
  footer: '',
  signatory_name: '',
  signatory_title: '',
  signature_image: '',
  seal_image: '',
  ref_prefix: '',
}

export interface CompanyDocumentInput {
  title: string
  body: string
  /** Shown as "Date: …" at the top right (already formatted). */
  date?: string
  refNo?: string
}

const L = 18
const R = 192
const WIDTH = R - L
const BOTTOM = 270

/** Fit an image into a box, keeping its shape. */
function fit(doc: jsPDF, data: string, maxW: number, maxH: number) {
  const p = doc.getImageProperties(data)
  const k = Math.min(maxW / p.width, maxH / p.height)
  return { w: p.width * k, h: p.height * k }
}

function drawImage(doc: jsPDF, data: string, x: number, y: number, maxW: number, maxH: number) {
  try {
    const { w, h } = fit(doc, data, maxW, maxH)
    doc.addImage(data, x, y + (maxH - h), w, h)
    return w
  } catch {
    // A broken image never stops the document.
    return 0
  }
}

/** A letter on the company's format: letterhead, title, text, signatory, footer. */
export function buildCompanyDocument(format: DocumentFormat, input: CompanyDocumentInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })

  // Letterhead
  let top = 14
  let textX = L
  if (format.logo) {
    const w = drawImage(doc, format.logo, L, top, 34, 18)
    if (w) textX = L + w + 5
  }
  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(format.company_name || 'Company', textX, top + 6)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  const headLines = format.letterhead
    ? (doc.splitTextToSize(format.letterhead, R - textX) as string[]).slice(0, 4)
    : []
  headLines.forEach((line, i) => doc.text(line, textX, top + 11 + i * 4))
  top = Math.max(top + 20, top + 11 + headLines.length * 4)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.4)
  doc.line(L, top, R, top)

  // Reference and date
  let y = top + 8
  doc.setFontSize(10)
  doc.setTextColor(51, 65, 85)
  if (input.refNo) doc.text(`Ref: ${input.refNo}`, L, y)
  if (input.date) doc.text(`Date: ${input.date}`, R, y, { align: 'right' })
  if (input.refNo || input.date) y += 10

  // Title
  if (input.title.trim()) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(15, 23, 42)
    doc.text(input.title.trim().toUpperCase(), (L + R) / 2, y, { align: 'center' })
    y += 10
  }

  // Text: blank lines separate paragraphs, single line breaks are kept.
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(30, 41, 59)
  const paragraphs = input.body.replace(/\r\n/g, '\n').split(/\n\s*\n/)
  for (const para of paragraphs) {
    const lines = para
      .split('\n')
      .flatMap((l) => (l.trim() === '' ? [''] : (doc.splitTextToSize(l, WIDTH) as string[])))
    for (const line of lines) {
      if (y > BOTTOM) {
        doc.addPage()
        y = 20
      }
      doc.text(line, L, y)
      y += 5.6
    }
    y += 3
  }

  // Signatory
  const hasSignatory =
    format.signatory_name || format.signatory_title || format.signature_image || format.seal_image
  if (hasSignatory) {
    if (y + 38 > BOTTOM + 8) {
      doc.addPage()
      y = 24
    }
    y += 4
    doc.setFontSize(10)
    doc.setTextColor(51, 65, 85)
    doc.text(`For ${format.company_name || 'the company'}`, L, y)
    const imgTop = y + 2
    if (format.signature_image) drawImage(doc, format.signature_image, L, imgTop, 45, 18)
    if (format.seal_image) drawImage(doc, format.seal_image, L + 55, imgTop - 2, 26, 26)
    y = imgTop + 22
    doc.setDrawColor(148, 163, 184)
    doc.line(L, y, L + 55, y)
    y += 5
    if (format.signatory_name) {
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(15, 23, 42)
      doc.text(format.signatory_name, L, y)
      y += 5
    }
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(71, 85, 105)
    doc.text(format.signatory_title || 'Authorised signatory', L, y)
  }

  // Footer and page numbers on every page
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.setDrawColor(226, 232, 240)
    doc.line(L, 282, R, 282)
    if (format.footer) {
      const foot = (doc.splitTextToSize(format.footer, WIDTH - 20) as string[]).slice(0, 2)
      foot.forEach((line, j) => doc.text(line, (L + R) / 2, 286 + j * 3.5, { align: 'center' }))
    }
    if (pages > 1) doc.text(`Page ${i} of ${pages}`, R, 292, { align: 'right' })
  }
  return doc
}

export function companyDocumentFile(
  format: DocumentFormat,
  input: CompanyDocumentInput,
  fileName: string,
): File {
  const blob = buildCompanyDocument(format, input).output('blob')
  const safe = fileName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'document'
  return new File([blob], `${safe}.pdf`, { type: 'application/pdf' })
}

/** Fill {{variables}} in a template body. */
export function fillTemplate(body: string, values: Record<string, string>) {
  return body.replace(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/gi, (whole, name: string) => {
    const v = values[name.toLowerCase()]
    return v === undefined ? whole : v
  })
}

/** Variable names used in a template body, in order. */
export function templateVariables(body: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const m of body.matchAll(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/gi)) {
    const name = m[1].toLowerCase()
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}
