export type SuggestionSource = {
  title: string
  description?: string | null
  category_id: string | null
  created_at: string
  nature?: string | null
  assignee?: { full_name?: string | null; email?: string | null } | null
  status?: { is_terminal?: boolean | null } | null
}

export type TaskSuggestion = {
  title: string
  description: string | null
  nature: 'new' | 'routine'
  people: string[]
  open: number
  total: number
  /** Task-master entries only: who the task is for ("everyone" or names). */
  forWhom?: string
  /** Task-master entries only: users the task is for (empty = everyone). */
  userIds?: string[]
}

const key = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Tasks already created in a task group, one entry per task name (latest
 * wording and description), open ones first, then the most recent. `query`
 * narrows the list to names containing it.
 */
export function taskSuggestions(
  tasks: SuggestionSource[],
  categoryId: string,
  query = '',
): TaskSuggestion[] {
  if (!categoryId) return []
  const byName = new Map<string, TaskSuggestion & { lastAt: string }>()
  const latestFirst = tasks
    .filter((t) => t.category_id === categoryId && t.title.trim())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  for (const t of latestFirst) {
    const k = key(t.title)
    const person = t.assignee?.full_name || t.assignee?.email || ''
    const open = t.status?.is_terminal ? 0 : 1
    const entry = byName.get(k)
    if (!entry) {
      byName.set(k, {
        title: t.title.trim(),
        description: t.description?.trim() || null,
        nature: t.nature === 'routine' ? 'routine' : 'new',
        people: person ? [person] : [],
        open,
        total: 1,
        lastAt: t.created_at,
      })
      continue
    }
    entry.open += open
    entry.total += 1
    if (!entry.description && t.description?.trim()) entry.description = t.description.trim()
    if (person && !entry.people.includes(person)) entry.people.push(person)
  }
  const q = key(query)
  return [...byName.values()]
    .filter((s) => !q || key(s.title).includes(q))
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || b.lastAt.localeCompare(a.lastAt))
    .map(({ lastAt: _lastAt, ...s }) => s)
}

/** Number of distinct task names per group, for the group picker. */
export function taskNamesPerGroup(tasks: SuggestionSource[]): Map<string, number> {
  const names = new Map<string, Set<string>>()
  for (const t of tasks) {
    if (!t.category_id || !t.title.trim()) continue
    const set = names.get(t.category_id) ?? new Set<string>()
    set.add(key(t.title))
    names.set(t.category_id, set)
  }
  return new Map([...names].map(([id, set]) => [id, set.size]))
}
