/**
 * Splits one leave period into paid and unpaid requests. The first `paidDays`
 * working days are paid. A paid day is never spent on a Sunday or holiday,
 * which are off anyway; off days stay inside an unpaid stretch only when they
 * lie between two unpaid days.
 */
export interface LeavePart {
  paid: boolean
  start: string
  end: string
  days: number
}

const next = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function datesBetween(start: string, end: string): string[] {
  const out: string[] = []
  // A year is far more than any leave; the limit only guards a typo in a date.
  for (let d = start; d <= end && out.length < 366; d = next(d)) out.push(d)
  return out
}

export const workingDates = (start: string, end: string, holidays: ReadonlySet<string>) =>
  !start || !end || end < start
    ? []
    : datesBetween(start, end).filter(
        (d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0 && !holidays.has(d),
      )

export function splitLeave(
  start: string,
  end: string,
  paidDays: number,
  holidays: ReadonlySet<string>,
): LeavePart[] {
  const working = workingDates(start, end, holidays)
  const paidSet = new Set(working.slice(0, Math.max(0, paidDays)))
  const workingSet = new Set(working)
  const parts: LeavePart[] = []
  for (const date of working) {
    const paid = paidSet.has(date)
    const last = parts[parts.length - 1]
    if (last && last.paid === paid) {
      let d = next(last.end)
      while (d < date && !workingSet.has(d)) d = next(d)
      const joined = d === date
      // Unpaid may run across off days; paid only joins the very next day.
      if (joined && (!paid || next(last.end) === date)) {
        last.days += datesBetween(next(last.end), date).length
        last.end = date
        continue
      }
    }
    parts.push({ paid, start: date, end: date, days: 1 })
  }
  return parts
}
