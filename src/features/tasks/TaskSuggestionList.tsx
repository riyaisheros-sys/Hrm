import { Repeat } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { TaskSuggestion } from './suggestions'

/**
 * Tasks already in the chosen group, shown under the task name the way the
 * Planning slot lists a group's tasks. Picking one fills in its name (and its
 * description when none is written yet).
 */
export function TaskSuggestionList({
  groupName,
  suggestions,
  typed,
  selectedTitle,
  onPick,
  fromMaster = false,
}: {
  groupName: string
  /** True when the list comes from Centralized Masters → Task master. */
  fromMaster?: boolean
  suggestions: TaskSuggestion[]
  /** True when the list is narrowed by the typed name. */
  typed: boolean
  selectedTitle: string
  onPick: (s: TaskSuggestion) => void
}) {
  const selected = selectedTitle.trim().toLowerCase()
  return (
    <div data-testid="task-suggestions" data-source={fromMaster ? 'master' : 'history'}>
      <p className="mb-1 text-xs text-slate-500">
        {typed ? 'Matching tasks' : 'Tasks'} in <span className="font-medium">{groupName}</span>
        {suggestions.length > 0 && ` (${suggestions.length})`}
        {fromMaster ? ' from the task master · pick one' : ' · pick one or type a new name'}
      </p>
      <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white">
        {suggestions.length === 0 ? (
          <p className="px-3 py-2 text-xs text-slate-400" data-testid="task-suggestions-empty">
            {typed
              ? 'No task with this name yet; it will be a new one.'
              : 'No tasks in this group yet.'}
          </p>
        ) : (
          suggestions.map((s) => {
            const isSelected = s.title.toLowerCase() === selected
            return (
              <button
                key={s.title}
                type="button"
                data-testid="task-suggestion"
                onClick={() => onPick(s)}
                className={cn(
                  'flex w-full items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-left text-sm last:border-b-0',
                  isSelected ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-50',
                )}
              >
                <span className="min-w-0 flex-1 truncate text-slate-800">{s.title}</span>
                {s.nature === 'routine' && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-sky-700">
                    <Repeat className="size-3" /> Routine
                  </span>
                )}
                <span
                  className="max-w-[45%] shrink-0 truncate text-[11px] text-slate-400"
                  title={s.forWhom ?? s.people.join(', ')}
                >
                  {s.forWhom !== undefined ? (
                    `for ${s.forWhom}`
                  ) : (
                    <>
                      {s.open > 0 ? `${s.open} open` : 'done'}
                      {s.people.length > 0 && ` · ${s.people.slice(0, 2).join(', ')}`}
                      {s.people.length > 2 && ` +${s.people.length - 2}`}
                    </>
                  )}
                </span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
