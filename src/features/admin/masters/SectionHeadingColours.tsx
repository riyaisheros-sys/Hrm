import { Palette, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/toast-context'
import { HeadingColourPicker } from '@/components/ui/HeadingColourPicker'
import {
  MASTERS_HEADING_PAGE_BG,
  mastersHeadingKey,
  type MastersHeadingColours,
} from './useMastersHeadingColours'

export function SectionHeadingColoursCard({
  state,
  sections,
}: {
  state: MastersHeadingColours
  sections: string[]
}) {
  const toast = useToast()
  const count = sections.filter((s) => state.saved[mastersHeadingKey(s)]).length

  if (!state.editing) {
    return (
      <div
        data-testid="section-colours-card"
        className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3"
      >
        <div className="flex items-center gap-2">
          <Palette className="text-brand-600 size-4" />
          <div>
            <div className="text-sm font-semibold text-slate-900">Section heading colours</div>
            <div className="text-xs text-slate-500">
              Colour each section heading on this page (People, Tasks, …) for everyone
              {count > 0 && ` · ${count} coloured`}
            </div>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          data-testid="section-colours-edit"
          onClick={state.start}
          disabled={!state.supported}
        >
          Customise headings
        </Button>
        {!state.supported && (
          <p
            className="basis-full text-xs text-amber-700"
            data-testid="section-colours-unsupported"
          >
            Section heading colours are waiting for a database update.
          </p>
        )}
      </div>
    )
  }

  const selectedKey = mastersHeadingKey(state.selected)
  return (
    <div
      data-testid="section-colours-card"
      className="border-brand-200 mb-4 space-y-3 rounded-xl border bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-2">
          <Palette className="text-brand-600 size-4" />
          <div className="text-sm font-semibold text-slate-900">Section heading colours</div>
        </div>
        <div className="min-w-48">
          <Label htmlFor="section-colours-select" className="text-xs text-slate-500">
            Heading
          </Label>
          <Select
            id="section-colours-select"
            data-testid="section-colours-select"
            className="h-8 text-sm"
            value={state.selected}
            onChange={(e) => state.select(e.target.value)}
          >
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
                {state.colours[mastersHeadingKey(s)] ? ' •' : ''}
              </option>
            ))}
          </Select>
        </div>
        <p className="pb-1.5 text-xs text-slate-500">or click a heading below</p>
      </div>

      <HeadingColourPicker
        label={state.selected}
        value={state.colours[selectedKey]}
        pageBackground={MASTERS_HEADING_PAGE_BG}
        onChange={(colour) => state.setColour(state.selected, colour)}
        testid="section-colours-picker"
      />

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <Button
          size="sm"
          variant="ghost"
          data-testid="section-colours-reset-all"
          onClick={state.resetAll}
        >
          <RotateCcw className="size-3.5" /> Reset all headings
        </Button>
        <span className="text-xs text-slate-500">
          Changes show on this page now and for everyone after Save.
        </span>
        <div className="ml-auto flex gap-2">
          <Button
            size="sm"
            variant="outline"
            data-testid="section-colours-cancel"
            onClick={state.cancel}
            disabled={state.save.isPending}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            data-testid="section-colours-save"
            loading={state.save.isPending}
            disabled={!state.dirty}
            onClick={() =>
              state.commit(
                () => toast.success('Heading colours saved', 'Everyone now sees these colours.'),
                (message) => toast.error('Could not save heading colours', message),
              )
            }
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  )
}
