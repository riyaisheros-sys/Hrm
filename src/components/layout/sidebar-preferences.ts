import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import { normaliseHeadingColours, type HeadingColourMap } from '@/lib/appearance'

export type SidebarMode = 'admin' | 'employee'

export interface SidebarPreferences {
  order: string[]
  hidden: string[]
  collapsed: boolean
  /** Group ids the user has collapsed in the sidebar. */
  collapsedGroups: string[]
  /** Tabs moved to another section: tab id → section id. */
  itemGroups: Record<string, string>
  /** The user's own named sections (ids start with `sec_`). */
  sections: SidebarSection[]
  /** Section heading colours: section id → text / highlight colour. */
  headingColors: HeadingColourMap
}

/** Sections every sidebar has (see sidebar-groups). */
const BUILT_IN_SECTIONS = new Set(['home', 'entries', 'reports'])

export interface SidebarSection {
  id: string
  label: string
}

const SECTION_ID = /^sec_[a-z0-9]{4,20}$/

export const newSectionId = () => `sec_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`

const defaults = (ids: string[]): SidebarPreferences => ({
  order: ids,
  hidden: [],
  collapsed: false,
  collapsedGroups: [],
  itemGroups: {},
  sections: [],
  headingColors: {},
})

export function normalizeSidebarPreferences(
  ids: string[],
  value?: Partial<SidebarPreferences> | null,
): SidebarPreferences {
  const valid = new Set(ids)
  const seen = new Set<string>()
  const savedOrder = Array.isArray(value?.order) ? value.order : []
  const order: string[] = []
  for (const id of savedOrder) {
    if (valid.has(id) && !seen.has(id)) {
      seen.add(id)
      order.push(id)
    }
  }
  for (const id of ids) if (!seen.has(id)) order.push(id)
  const hidden = [...new Set(Array.isArray(value?.hidden) ? value.hidden : [])].filter((id) =>
    valid.has(id),
  )
  const collapsedGroups = Array.isArray(value?.collapsedGroups)
    ? [...new Set(value!.collapsedGroups)]
    : []
  const sections: SidebarSection[] = []
  for (const sec of Array.isArray(value?.sections) ? value.sections : []) {
    const label = typeof sec?.label === 'string' ? sec.label.trim().slice(0, 40) : ''
    if (sec && SECTION_ID.test(sec.id) && label && !sections.some((x) => x.id === sec.id))
      sections.push({ id: sec.id, label })
  }
  const sectionIds = new Set(sections.map((x) => x.id))
  const itemGroups: Record<string, string> = {}
  const rawGroups =
    value?.itemGroups && typeof value.itemGroups === 'object' ? value.itemGroups : {}
  for (const [id, group] of Object.entries(rawGroups)) {
    if (!valid.has(id) || typeof group !== 'string') continue
    // A tab in a deleted section goes back to its usual place.
    if (group.startsWith('sec_') && !sectionIds.has(group)) continue
    itemGroups[id] = group
  }
  // Colours of deleted sections are dropped.
  const headingColors = normaliseHeadingColours(
    value?.headingColors,
    (id) => BUILT_IN_SECTIONS.has(id) || sectionIds.has(id),
  )
  return {
    order,
    hidden,
    collapsed: value?.collapsed === true,
    collapsedGroups,
    itemGroups,
    sections,
    headingColors,
  }
}

export function moveSidebarItem(order: string[], sourceId: string, targetId: string): string[] {
  if (sourceId === targetId) return order
  const from = order.indexOf(sourceId)
  const to = order.indexOf(targetId)
  if (from < 0 || to < 0) return order
  const next = [...order]
  next.splice(from, 1)
  next.splice(to, 0, sourceId)
  return next
}

export function moveSidebarItemBy(order: string[], id: string, offset: -1 | 1): string[] {
  const from = order.indexOf(id)
  const to = from + offset
  if (from < 0 || to < 0 || to >= order.length) return order
  const next = [...order]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

function storageKey(userId: string, mode: SidebarMode) {
  return `hrms-sidebar:${userId}:${mode}`
}

function readLocal(userId: string, mode: SidebarMode): Partial<SidebarPreferences> | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId, mode)) ?? 'null')
  } catch {
    return null
  }
}

function writeLocal(userId: string, mode: SidebarMode, value: SidebarPreferences) {
  try {
    localStorage.setItem(storageKey(userId, mode), JSON.stringify(value))
  } catch {
    // Browser storage may be unavailable; Supabase remains the source of truth.
  }
}

export function useSidebarPreferences(mode: SidebarMode, ids: string[]) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const userId = user?.id ?? ''
  const key = ['sidebar-preferences', userId, mode]

  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const local = readLocal(userId, mode)
      const { data, error } = await supabase
        .from('sidebar_preferences')
        .select('*')
        .eq('user_id', userId)
        .eq('view_mode', mode)
        .maybeSingle()

      if (error) {
        console.warn('Could not load cloud sidebar preferences; using this device.', error.message)
        return normalizeSidebarPreferences(ids, local)
      }
      // item_groups / custom_sections / heading_colors are newer than the generated types.
      const extra = data as {
        item_groups?: unknown
        custom_sections?: unknown
        heading_colors?: unknown
      } | null
      const remote = data
        ? {
            order: data.item_order,
            hidden: data.hidden_items,
            collapsed: data.collapsed,
            collapsedGroups: data.collapsed_groups ?? [],
            itemGroups: (extra?.item_groups ?? local?.itemGroups ?? {}) as Record<string, string>,
            sections: (extra?.custom_sections ?? local?.sections ?? []) as SidebarSection[],
            headingColors: (extra?.heading_colors ??
              local?.headingColors ??
              {}) as HeadingColourMap,
          }
        : local
      const normalized = normalizeSidebarPreferences(ids, remote)
      writeLocal(userId, mode, normalized)
      return normalized
    },
    placeholderData: () => normalizeSidebarPreferences(ids, readLocal(userId, mode)),
  })

  const save = useMutation({
    mutationFn: async (value: SidebarPreferences) => {
      const normalized = normalizeSidebarPreferences(ids, value)
      writeLocal(userId, mode, normalized)
      const row = {
        user_id: userId,
        view_mode: mode,
        item_order: normalized.order,
        hidden_items: normalized.hidden,
        collapsed: normalized.collapsed,
        collapsed_groups: normalized.collapsedGroups,
      }
      const withSections = {
        ...row,
        item_groups: normalized.itemGroups,
        custom_sections: normalized.sections,
      }
      let { error } = await supabase
        .from('sidebar_preferences')
        .upsert({ ...withSections, heading_colors: normalized.headingColors } as typeof row, {
          onConflict: 'user_id,view_mode',
        })
      // Before the heading colours update is on the database, keep the rest synced
      // (the colours stay on this device until then).
      if (error && /heading_colors/.test(error.message))
        ({ error } = await supabase
          .from('sidebar_preferences')
          .upsert(withSections as typeof row, { onConflict: 'user_id,view_mode' }))
      // Before the sections update is on the database, keep the rest synced.
      if (error && /item_groups|custom_sections/.test(error.message))
        ({ error } = await supabase
          .from('sidebar_preferences')
          .upsert(row, { onConflict: 'user_id,view_mode' }))
      return { value: normalized, synced: !error, error: error?.message }
    },
    onSuccess: ({ value }) => qc.setQueryData(key, value),
  })

  return {
    preferences: normalizeSidebarPreferences(ids, query.data ?? defaults(ids)),
    isLoading: query.isLoading,
    save,
  }
}
