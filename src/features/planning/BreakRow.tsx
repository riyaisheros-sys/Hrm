import { formatMinutes } from '@/features/attendance/geo'

export function BreakRow({
  start,
  end,
  duration,
}: {
  start: string
  end: string
  duration: number
}) {
  return (
    <li
      data-testid="planning-break"
      className="flex flex-wrap items-center gap-3 bg-amber-50 px-4 py-2 text-sm text-amber-900"
    >
      <span className="tabular-nums">
        {start}–{end}
      </span>
      <strong>Break</strong>
      <span>{formatMinutes(duration)}</span>
    </li>
  )
}
