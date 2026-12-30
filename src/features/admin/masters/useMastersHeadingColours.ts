import { useState } from 'react'
import {
  useSaveSectionHeadingColours,
  useSectionHeadingColours,
  withHeadingColour,
  type HeadingColourMap,
} from '@/lib/appearance'

/** Key under which a Centralized Masters section heading's colour is stored. */
export const mastersHeadingKey = (section: string) => `masters:${section}`

/** Background behind the section headings on this page (slate-50). */
export const MASTERS_HEADING_PAGE_BG = '#f8fafc'

/**
 * Colours of the Centralized Masters section headings (People, Tasks, …), one
 * set for everyone. While editing, the page previews the draft; Save stores
 * it, Cancel puts the saved colours back.
 */
export function useMastersHeadingColours(firstSection: string) {
  const { data } = useSectionHeadingColours()
  const save = useSaveSectionHeadingColours()
  const saved = data?.colours ?? {}
  const [draft, setDraft] = useState<HeadingColourMap | null>(null)
  const [selected, setSelected] = useState(firstSection)
  return {
    supported: data?.supported ?? true,
    saved,
    /** What the page shows: the draft while editing, else the saved colours. */
    colours: draft ?? saved,
    editing: draft !== null,
    dirty: draft !== null && JSON.stringify(draft) !== JSON.stringify(saved),
    selected,
    select: (section: string) => {
      setSelected(section)
      if (draft === null) setDraft(saved)
    },
    start: () => setDraft(saved),
    cancel: () => setDraft(null),
    setColour: (section: string, colour: { text: string | null; bg: string | null }) =>
      setDraft((current) =>
        withHeadingColour(current ?? saved, mastersHeadingKey(section), colour),
      ),
    resetAll: () =>
      setDraft((current) =>
        Object.fromEntries(
          Object.entries(current ?? saved).filter(([key]) => !key.startsWith('masters:')),
        ),
      ),
    save,
    commit: (onDone: () => void, onError: (message: string) => void) => {
      if (draft === null) return
      save.mutate(draft, {
        onSuccess: () => {
          setDraft(null)
          onDone()
        },
        onError: (err) => onError((err as Error).message),
      })
    },
  }
}

export type MastersHeadingColours = ReturnType<typeof useMastersHeadingColours>
