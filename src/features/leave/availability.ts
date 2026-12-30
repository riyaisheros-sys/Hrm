/**
 * Which leave types an employee can apply for (client, 30 Dec): a paid type
 * (Paid, Casual, Sick, …) is offered only while it has days left; unpaid types
 * are always offered. "Left" = allocated − used − waiting for approval, for the
 * year the leave starts in — the same rule the database applies on submit.
 */

export interface LeaveTypeLike {
  id: string
  name: string
  is_paid: boolean
  is_active?: boolean | null
}

export interface LeaveBalanceLike {
  leave_type_id: string
  year: number
  allocated: number | string
  used: number | string
}

export interface LeaveRequestLike {
  id: string
  leave_type_id: string
  status: string
  start_date: string
  days: number | string
}

export interface LeaveOption<T extends LeaveTypeLike = LeaveTypeLike> {
  type: T
  /** Days left, or null for an unpaid type (no balance). */
  left: number | null
}

/** Avoids 0.30000000000000004 from quarter and half days. */
const tidy = (n: number) => Math.round(n * 100) / 100

/** The year a leave starting on `startDate` counts against (this year if no date yet). */
export const leaveYear = (startDate: string, today = new Date()) =>
  /^\d{4}-/.test(startDate) ? Number(startDate.slice(0, 4)) : today.getFullYear()

/** Days of a paid type still free in `year`; `excludeRequestId` is the request being edited. */
export function leaveLeft(
  typeId: string,
  year: number,
  balances: readonly LeaveBalanceLike[],
  requests: readonly LeaveRequestLike[],
  excludeRequestId?: string,
): number {
  const balance = balances.find((b) => b.leave_type_id === typeId && b.year === year)
  const waiting = requests
    .filter(
      (r) =>
        r.status === 'pending' &&
        r.leave_type_id === typeId &&
        r.id !== excludeRequestId &&
        leaveYear(r.start_date) === year,
    )
    .reduce((sum, r) => sum + Number(r.days), 0)
  const left = balance ? Number(balance.allocated) - Number(balance.used) - waiting : 0
  return Math.max(0, tidy(left))
}

/** Days waiting for approval for one type in a year (shown next to the balance). */
export function leaveWaiting(
  typeId: string,
  year: number,
  requests: readonly LeaveRequestLike[],
  excludeRequestId?: string,
): number {
  return tidy(
    requests
      .filter(
        (r) =>
          r.status === 'pending' &&
          r.leave_type_id === typeId &&
          r.id !== excludeRequestId &&
          leaveYear(r.start_date) === year,
      )
      .reduce((sum, r) => sum + Number(r.days), 0),
  )
}

/** Active types the employee can choose: paid ones with days left, and unpaid ones. */
export function leaveOptions<T extends LeaveTypeLike>(
  types: readonly T[],
  year: number,
  balances: readonly LeaveBalanceLike[],
  requests: readonly LeaveRequestLike[],
  excludeRequestId?: string,
): LeaveOption<T>[] {
  return types
    .filter((t) => t.is_active !== false)
    .map((type) => ({
      type,
      left: type.is_paid ? leaveLeft(type.id, year, balances, requests, excludeRequestId) : null,
    }))
    .filter((o) => o.left === null || o.left > 0)
}

/**
 * The pre-selected type: Paid leave while it has days left (found by name, so
 * the list order does not decide it), otherwise unpaid. Casual or Sick leave
 * is never pre-selected; the employee picks it.
 */
export function defaultLeaveOption<T extends LeaveTypeLike>(
  options: readonly LeaveOption<T>[],
): LeaveOption<T> | undefined {
  return (
    options.find((o) => o.type.is_paid && /^paid\b/i.test(o.type.name.trim())) ??
    options.find((o) => !o.type.is_paid) ??
    options[0]
  )
}

/** "2 days", "1 day", "0.5 day". */
export const dayCount = (n: number) => `${tidy(n)} ${n === 1 || n < 1 ? 'day' : 'days'}`
