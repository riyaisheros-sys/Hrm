import { useMemo, useState } from 'react'
import {
  ArrowDownAZ,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  PanelLeftClose,
  Pencil,
  Plus,
  Trash2,
  Palette,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  moveSidebarItem,
  moveSidebarItemBy,
  newSectionId,
  normalizeSidebarPreferences,
  type SidebarPreferences,
} from './sidebar-preferences'
import { sectionOf, sectionsFor } from './sidebar-groups'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { HeadingColourPicker } from '@/components/ui/HeadingColourPicker'
import { headingColourStyle, withHeadingColour } from '@/lib/appearance'

export interface CustomizableSidebarItem {
  id: string
  label: string
  icon: LucideIcon
  group?: string
}

/**
 * Grouped sidebar customizer: shows items under their group header, with per-
 * item reorder/hide and a per-group collapse toggle (persisted via prefs so
 * the sidebar remembers which sections the user wants shut).
 */
export function SidebarCustomizer({
  open,
  mode = 'admin',
  items,
  value,
  saving,
  onClose,
  onSave,
}: {
  open: boolean
  mode?: 'admin' | 'employee'
  items: CustomizableSidebarItem[]
  value: SidebarPreferences
  saving: boolean
  onClose: () => void
  onSave: (value: SidebarPreferences) => void
}) {
  const ids = items.map((item) => item.id)
  const [draft, setDraft] = useState(() => normalizeSidebarPreferences(ids, value))
  const [dragging, setDragging] = useState<string | null>(null)

  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const ordered = draft.order.map((id) => byId.get(id)).filter(Boolean) as CustomizableSidebarItem[]
  const hidden = new Set(draft.hidden)
  const groupsCollapsed = new Set(draft.collapsedGroups)

  const sectionDefs = sectionsFor(mode, draft)
  const groupOfItem = (id: string) => sectionOf(mode, draft, id)
  const groups = sectionDefs
    .map((def) => ({
      ...def,
      custom: def.id.startsWith('sec_'),
      items: ordered.filter((item) => groupOfItem(item.id) === def.id),
    }))
    // Own sections show even when empty, so tabs can be moved into them.
    .filter((group) => group.items.length > 0 || group.custom)
  const [newSection, setNewSection] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null)
  // Section whose heading colour is being picked (client, 30 Dec).
  const [colouring, setColouring] = useState<string | null>(null)
  const colouredCount = Object.keys(draft.headingColors).length

  function moveToSection(id: string, sectionId: string) {
    setDraft((current) => {
      const itemGroups = { ...current.itemGroups }
      const usual = items.find((i) => i.id === id)?.group
      if (sectionId === usual) delete itemGroups[id]
      else itemGroups[id] = sectionId
      return { ...current, itemGroups }
    })
  }

  function addSection() {
    const label = (newSection ?? '').trim().slice(0, 40)
    if (!label) return
    setDraft((current) => ({
      ...current,
      sections: [...current.sections, { id: newSectionId(), label }],
    }))
    setNewSection(null)
  }

  function removeSection(sectionId: string) {
    setDraft((current) => ({
      ...current,
      sections: current.sections.filter((x) => x.id !== sectionId),
      itemGroups: Object.fromEntries(
        Object.entries(current.itemGroups).filter(([, g]) => g !== sectionId),
      ),
      collapsedGroups: current.collapsedGroups.filter((g) => g !== sectionId),
    }))
  }

  function toggle(id: string) {
    setDraft((current) => ({
      ...current,
      hidden: current.hidden.includes(id)
        ? current.hidden.filter((itemId) => itemId !== id)
        : [...current.hidden, id],
    }))
  }

  function toggleGroup(groupId: string) {
    setDraft((current) => ({
      ...current,
      collapsedGroups: current.collapsedGroups.includes(groupId)
        ? current.collapsedGroups.filter((id) => id !== groupId)
        : [...current.collapsedGroups, groupId],
    }))
  }

  return (
    <Modal open={open} onClose={onClose} title="Customize sidebar" testid="sidebar-customizer">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Compact sidebar</p>
            <p className="text-xs text-slate-500">Show icons only on larger screens.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.collapsed}
            data-testid="sidebar-compact-toggle"
            onClick={() => setDraft((current) => ({ ...current, collapsed: !current.collapsed }))}
            className={cn(
              'relative h-6 w-11 shrink-0 rounded-full transition-colors',
              draft.collapsed ? 'bg-brand-600' : 'bg-slate-300',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform',
                draft.collapsed ? 'translate-x-5' : 'translate-x-0.5',
              )}
            />
            <span className="sr-only">Compact sidebar</span>
          </button>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Modules</h3>
              <p className="text-xs text-slate-500">
                Drag to reorder or into another section, or pick a section for a tab. Click a
                section header to collapse it in the sidebar. Use the palette to colour a section
                heading (only in your sidebar).
              </p>
            </div>
            <button
              type="button"
              className="text-brand-600 text-xs font-medium hover:underline"
              onClick={() =>
                setDraft((current) => ({ ...current, hidden: [], collapsedGroups: [] }))
              }
            >
              Show all
            </button>
          </div>

          <div
            className="max-h-[50vh] space-y-3 overflow-y-auto pr-1"
            data-testid="sidebar-customizer-list"
          >
            {groups.map((group) => {
              const groupCollapsed = groupsCollapsed.has(group.id)
              return (
                <section
                  key={group.id}
                  data-testid={`sidebar-customizer-group-${group.id}`}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    // Dropped on the section itself (not on a tab): move it here.
                    if (dragging && groupOfItem(dragging) !== group.id)
                      moveToSection(dragging, group.id)
                    setDragging(null)
                  }}
                >
                  <div className="flex items-center gap-1">
                    {renaming?.id === group.id ? (
                      <form
                        className="flex flex-1 items-center gap-1 pb-1"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const label = renaming.label.trim().slice(0, 40)
                          if (label)
                            setDraft((current) => ({
                              ...current,
                              sections: current.sections.map((x) =>
                                x.id === group.id ? { ...x, label } : x,
                              ),
                            }))
                          setRenaming(null)
                        }}
                      >
                        <input
                          autoFocus
                          data-testid="sidebar-section-rename-input"
                          className="h-7 flex-1 rounded border border-slate-300 px-2 text-xs"
                          value={renaming.label}
                          onChange={(event) =>
                            setRenaming({ id: group.id, label: event.target.value })
                          }
                        />
                        <Button size="sm" type="submit">
                          Save
                        </Button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        aria-expanded={!groupCollapsed}
                        data-testid={`sidebar-customizer-group-toggle-${group.id}`}
                        onClick={() => toggleGroup(group.id)}
                        style={headingColourStyle(draft.headingColors[group.id], '#ffffff').style}
                        className={cn(
                          'flex flex-1 items-center justify-between rounded-md px-1 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase hover:text-slate-700',
                          draft.headingColors[group.id]?.bg && 'px-2 pt-1',
                        )}
                      >
                        <span>{group.label}</span>
                        <ChevronDown
                          className={cn(
                            'size-3.5 transition-transform',
                            groupCollapsed && '-rotate-90',
                          )}
                        />
                      </button>
                    )}
                    {group.id !== 'home' && renaming?.id !== group.id && (
                      <button
                        type="button"
                        aria-label={`Colour of the ${group.label} heading`}
                        aria-expanded={colouring === group.id}
                        data-testid={`sidebar-section-colour-${group.id}`}
                        className={cn(
                          'rounded p-1 hover:bg-slate-100 hover:text-slate-700',
                          colouring === group.id || draft.headingColors[group.id]
                            ? 'text-brand-600'
                            : 'text-slate-400',
                        )}
                        onClick={() => setColouring(colouring === group.id ? null : group.id)}
                      >
                        <Palette className="size-3" />
                      </button>
                    )}
                    {group.custom && renaming?.id !== group.id && (
                      <>
                        <button
                          type="button"
                          aria-label={`Rename section ${group.label}`}
                          data-testid="sidebar-section-rename"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          onClick={() => setRenaming({ id: group.id, label: group.label })}
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete section ${group.label}`}
                          data-testid="sidebar-section-delete"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          onClick={() => removeSection(group.id)}
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </>
                    )}
                  </div>
                  {colouring === group.id && (
                    <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <HeadingColourPicker
                        label={group.label}
                        value={draft.headingColors[group.id]}
                        pageBackground="#ffffff"
                        testid={`sidebar-colour-picker-${group.id}`}
                        onChange={(colour) =>
                          setDraft((current) => ({
                            ...current,
                            headingColors: withHeadingColour(
                              current.headingColors,
                              group.id,
                              colour,
                            ),
                          }))
                        }
                      />
                    </div>
                  )}
                  {group.items.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-300 px-2 py-3 text-center text-xs text-slate-400">
                      Drag tabs here or pick this section on a tab. Deleting the section puts its
                      tabs back.
                    </p>
                  )}
                  {!groupCollapsed && (
                    <ul className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon
                        const isHidden = hidden.has(item.id)
                        const flatIndex = draft.order.indexOf(item.id)
                        return (
                          <li
                            key={item.id}
                            draggable
                            onDragStart={() => setDragging(item.id)}
                            onDragEnd={() => setDragging(null)}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                              event.stopPropagation()
                              if (dragging) {
                                // Dropped on a tab in another section: it moves there too.
                                if (groupOfItem(dragging) !== group.id)
                                  moveToSection(dragging, group.id)
                                setDraft((current) => ({
                                  ...current,
                                  order: moveSidebarItem(current.order, dragging, item.id),
                                }))
                              }
                              setDragging(null)
                            }}
                            data-testid={`sidebar-customizer-item-${item.id}`}
                            className={cn(
                              'flex items-center gap-2 rounded-lg border px-2 py-2',
                              dragging === item.id
                                ? 'border-brand-300 bg-brand-50 opacity-60'
                                : 'border-slate-200 bg-white',
                              isHidden && 'opacity-60',
                            )}
                          >
                            <GripVertical
                              className="size-4 cursor-grab text-slate-400"
                              aria-hidden="true"
                            />
                            <Icon className="size-4 text-slate-500" />
                            <span className="min-w-0 flex-1 truncate text-sm text-slate-800">
                              {item.label}
                            </span>
                            <select
                              aria-label={`Section for ${item.label}`}
                              data-testid={`sidebar-move-${item.id}`}
                              value={group.id}
                              onChange={(event) => moveToSection(item.id, event.target.value)}
                              className="h-7 max-w-28 rounded border border-slate-200 bg-white px-1 text-xs text-slate-600"
                            >
                              {sectionDefs.map((def) => (
                                <option key={def.id} value={def.id}>
                                  {def.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              aria-label={`Move ${item.label} up`}
                              disabled={flatIndex === 0}
                              onClick={() =>
                                setDraft((current) => ({
                                  ...current,
                                  order: moveSidebarItemBy(current.order, item.id, -1),
                                }))
                              }
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ChevronUp className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${item.label} down`}
                              disabled={flatIndex === draft.order.length - 1}
                              onClick={() =>
                                setDraft((current) => ({
                                  ...current,
                                  order: moveSidebarItemBy(current.order, item.id, 1),
                                }))
                              }
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ChevronDown className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`${isHidden ? 'Show' : 'Hide'} ${item.label}`}
                              aria-pressed={isHidden}
                              onClick={() => toggle(item.id)}
                              className={cn(
                                'rounded p-1 hover:bg-slate-100',
                                isHidden ? 'text-slate-400' : 'text-brand-600',
                              )}
                            >
                              {isHidden ? (
                                <EyeOff className="size-4" />
                              ) : (
                                <Eye className="size-4" />
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
          <div className="mt-2">
            {newSection === null ? (
              <button
                type="button"
                data-testid="sidebar-new-section"
                className="text-brand-600 text-xs font-medium hover:underline"
                onClick={() => setNewSection('')}
              >
                <Plus className="mr-1 inline size-3.5" />
                New section
              </button>
            ) : (
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  addSection()
                }}
              >
                <input
                  autoFocus
                  data-testid="sidebar-new-section-input"
                  placeholder="Section name, e.g. HR"
                  maxLength={40}
                  className="h-8 flex-1 rounded-lg border border-slate-300 px-2 text-sm"
                  value={newSection}
                  onChange={(event) => setNewSection(event.target.value)}
                />
                <Button size="sm" type="submit" data-testid="sidebar-new-section-add">
                  Add
                </Button>
                <Button size="sm" type="button" variant="ghost" onClick={() => setNewSection(null)}>
                  Cancel
                </Button>
              </form>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="sidebar-sort-az"
              onClick={() => {
                // Sort each group's items A-Z while keeping groups in their
                // native display order. Dashboard stays pinned at the top.
                const byId = new Map(items.map((i) => [i.id, i]))
                const sorted = draft.order
                  .map((id) => byId.get(id))
                  .filter(Boolean) as CustomizableSidebarItem[]
                sorted.sort((a, b) => {
                  // Dashboard-equivalents come first (they usually sit in the
                  // 'home' group — keep that stable at the very top).
                  if (groupOfItem(a.id) !== groupOfItem(b.id)) return 0
                  return a.label.localeCompare(b.label)
                })
                setDraft((current) => ({
                  ...current,
                  order: sorted.map((i) => i.id),
                }))
              }}
            >
              <ArrowDownAZ className="size-4" /> Sort A–Z
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="sidebar-reset"
              onClick={() =>
                setDraft({
                  order: ids,
                  hidden: [],
                  collapsed: false,
                  collapsedGroups: [],
                  itemGroups: {},
                  sections: [],
                  headingColors: {},
                })
              }
            >
              <PanelLeftClose className="size-4" /> Reset default
            </Button>
            {colouredCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="sidebar-reset-colours"
                onClick={() => setDraft((current) => ({ ...current, headingColors: {} }))}
              >
                <Palette className="size-4" /> Reset heading colours
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              data-testid="sidebar-save"
              loading={saving}
              onClick={() => onSave(normalizeSidebarPreferences(ids, draft))}
            >
              Save changes
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
