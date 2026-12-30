/** What a task master save or delete changed in people's Tasks lists. */
export interface TaskSyncResult {
  created: number
  updated: number
  removed: number
  kept: number
}

/** "Added to 2 people's Tasks · 1 kept (already started)" etc. */
export function syncSummary(sync: TaskSyncResult | null): string {
  if (!sync) return ''
  const people = (n: number) => `${n} ${n === 1 ? "person's" : "people's"}`
  const parts: string[] = []
  if (sync.created) parts.push(`added to ${people(sync.created)} Tasks`)
  if (sync.updated) parts.push(`${sync.updated} open task${sync.updated === 1 ? '' : 's'} updated`)
  if (sync.removed) parts.push(`removed from ${people(sync.removed)} Tasks (not started yet)`)
  if (sync.kept)
    parts.push(
      `${sync.kept} task${sync.kept === 1 ? '' : 's'} kept because ${
        sync.kept === 1 ? 'it was' : 'they were'
      } already started`,
    )
  return parts.join(' · ')
}
