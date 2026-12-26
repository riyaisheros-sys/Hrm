export interface SlotBoundary {
  index: number
  label: string
}

/** Generate planning slot boundaries from the configured cadence + window. */
export function generateSlots(
  dayStart: string,
  dayEnd: string,
  intervalHours: number,
): SlotBoundary[] {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + (m || 0)
  }
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

  const startMin = toMin(dayStart)
  const endMin = toMin(dayEnd)
  const step = Math.max(30, Math.round(intervalHours * 60))
  const slots: SlotBoundary[] = []
  let index = 0
  for (let t = startMin; t < endMin; t += step) {
    slots.push({ index, label: `${fmt(t)}–${fmt(Math.min(t + step, endMin))}` })
    index++
  }
  return slots
}

/**
 * Build a slot label ("HH:MM–HH:MM") for a flexible slot that starts at
 * `startTime` and runs for `intervalHours` hours (clamps to end of day).
 */
export function slotLabelFromStart(startTime: string, intervalHours: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const startMin = h * 60 + (m || 0)
  const endMin = Math.min(startMin + Math.round(intervalHours * 60), 24 * 60)
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
  return `${fmt(startMin)}–${fmt(endMin)}`
}

/** Build a "HH:MM–HH:MM" label for a slot with an explicit start and end. */
export function slotLabelFromRange(startTime: string, endTime: string): string {
  return `${startTime.slice(0, 5)}–${endTime.slice(0, 5)}`
}

/** Add `hours` to a "HH:MM" time, clamped to 23:59. */
export function addHours(startTime: string, hours: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const total = Math.min(h * 60 + (m || 0) + Math.round(hours * 60), 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// The setting stores hundredths of an hour. Round before converting to whole minutes.
export function minimumMinutes(hours: number) {
  return Math.ceil((Math.round(hours * 100) * 60) / 100)
}

type TimedSlot = { start_time: string | null; end_time: string | null }

function minutes(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export function dayTimeline<T extends TimedSlot>(slots: T[]) {
  const ordered = [...slots].sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))
  const rows: ({ slot: T } | { start: string; end: string; duration: number })[] = []
  let until = ''
  let planned = 0
  let breaks = 0
  for (const slot of ordered) {
    const start = slot.start_time?.slice(0, 5)
    const end = slot.end_time?.slice(0, 5)
    if (start && end && end > start) {
      if (until && start > until) {
        const duration = minutes(start) - minutes(until)
        rows.push({ start: until, end: start, duration })
        breaks += duration
      }
      if (end > until) {
        planned += minutes(end) - minutes(start > until ? start : until)
        until = end
      }
    }
    rows.push({ slot })
  }
  return { rows, planned, breaks }
}

// Prefer the next free interval. After hours, offer the first unfinished gap.
export function nextSlot(
  slots: TimedSlot[],
  dayStart: string,
  dayEnd: string,
  hours: number,
  now?: string,
) {
  function find(from: string, limit: string) {
    let start = from
    for (const { start_time, end_time } of [...slots].sort((a, b) =>
      (a.start_time ?? '').localeCompare(b.start_time ?? ''),
    )) {
      const a = start_time?.slice(0, 5),
        b = end_time?.slice(0, 5)
      if (!a || !b || b <= a || b <= start) continue
      if (a > start) {
        if (a < limit) limit = a
        break
      }
      start = b
    }
    if (start >= limit) return null
    const end = addHours(start, hours)
    return { start, end: end < limit ? end : limit }
  }
  const from = now && now > dayStart ? now : dayStart
  return (
    find(from, dayEnd) ?? find(dayStart, dayEnd) ?? find(from, '23:59') ?? find('00:00', '23:59')
  )
}
