/** Pure helpers for the My Attendance page (tested separately). */

const WORKED = new Set(['full_day', 'present', 'three_quarter_day', 'half_day', 'quarter_day'])

/** Minutes after midnight of a timestamp, in the office timezone. */
export function minuteOfDay(ts: string, tz: string): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date(ts))
    .split(':')
    .map(Number)
  return (h % 24) * 60 + m
}

/** "10:00:00" → minutes after midnight. */
export const clockMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** In → out stretches of one day, as minutes after midnight. */
export function segments(
  punches: Array<{ punch_type: string; punched_at: string }>,
  tz: string,
  openUntil: number | null,
): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let start: number | null = null
  for (const p of punches) {
    const t = minuteOfDay(p.punched_at, tz)
    if (p.punch_type === 'in') start ??= t
    else if (start !== null) {
      out.push([start, Math.max(start, t)])
      start = null
    }
  }
  if (start !== null && openUntil !== null) out.push([start, Math.max(start, openUntil)])
  return out
}

/** Average worked minutes per worked day, and the share of on-time arrivals. */
export function monthStats(
  days: Array<{ status: string; worked_minutes: number | null; is_late: boolean | null }>,
) {
  const worked = days.filter((d) => WORKED.has(d.status) && (d.worked_minutes ?? 0) > 0)
  if (worked.length === 0) return null
  const avg = Math.round(worked.reduce((s, d) => s + (d.worked_minutes ?? 0), 0) / worked.length)
  const onTime = Math.round((worked.filter((d) => !d.is_late).length / worked.length) * 100)
  return { avgMinutes: avg, onTimePct: onTime, days: worked.length }
}

/** "1h 13m" / "45m". */
export const shortDuration = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

/** Every date from `from` to `to`, newest first. */
export function datesDesc(from: string, to: string): string[] {
  const out: string[] = []
  const d = new Date(`${to}T00:00:00Z`)
  const end = new Date(`${from}T00:00:00Z`)
  while (d >= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() - 1)
  }
  return out
}

export const shiftDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Monday-to-Sunday dates of the week that contains `date`. */
export function weekOf(date: string): string[] {
  const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  const monday = shiftDays(date, -dow)
  return Array.from({ length: 7 }, (_, i) => shiftDays(monday, i))
}
