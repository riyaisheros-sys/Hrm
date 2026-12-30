import { Check, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  HIGHLIGHT_PRESETS,
  TEXT_COLOUR_PRESETS,
  headingColourStyle,
  headingTextColour,
  normaliseColour,
  type HeadingColour,
} from '@/lib/appearance'

/**
 * Colour one heading: text colour and highlight (background), each from a
 * palette or any custom colour, with a live preview. Used for Centralized
 * Masters section headings and sidebar section headings.
 */
export function HeadingColourPicker({
  label,
  value,
  pageBackground,
  onChange,
  testid,
}: {
  label: string
  value: HeadingColour | undefined
  /** What the heading sits on when it has no highlight (for the readability check). */
  pageBackground: string
  onChange: (next: HeadingColour) => void
  testid: string
}) {
  const text = normaliseColour(value?.text)
  const bg = normaliseColour(value?.bg)
  const { style, unreadable } = headingColourStyle(value, pageBackground)

  return (
    <div data-testid={testid} className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">Preview</span>
        <span
          data-testid={`${testid}-preview`}
          className="rounded-md px-2 py-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase"
          style={{ backgroundColor: pageBackground, ...style }}
        >
          {label}
        </span>
        {(text || bg) && (
          <button
            type="button"
            data-testid={`${testid}-reset`}
            onClick={() => onChange({ text: null, bg: null })}
            className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="size-3" /> Reset this heading
          </button>
        )}
      </div>

      <SwatchRow
        title="Text colour"
        noneLabel="Default"
        presets={TEXT_COLOUR_PRESETS}
        current={text}
        onPick={(hex) => onChange({ text: hex, bg })}
        testid={`${testid}-text`}
      />
      <SwatchRow
        title="Highlight"
        noneLabel="None"
        presets={HIGHLIGHT_PRESETS}
        current={bg}
        onPick={(hex) => onChange({ text, bg: hex })}
        testid={`${testid}-bg`}
      />

      {unreadable && (
        <p className="text-xs text-amber-700" data-testid={`${testid}-unreadable`}>
          This text colour is hard to read {bg ? 'on this highlight' : 'here'}, so the heading uses{' '}
          {style?.color === '#ffffff' ? 'white' : 'dark'} text instead.
        </p>
      )}
    </div>
  )
}

function SwatchRow({
  title,
  noneLabel,
  presets,
  current,
  onPick,
  testid,
}: {
  title: string
  noneLabel: string
  presets: { label: string; value: string }[]
  current: string | null
  onPick: (hex: string | null) => void
  testid: string
}) {
  const isPreset = !!current && presets.some((p) => p.value === current)
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs font-medium text-slate-600">{title}</span>
      <button
        type="button"
        data-testid={`${testid}-none`}
        onClick={() => onPick(null)}
        className={cn(
          'h-6 rounded-full border px-2.5 text-[11px] font-medium',
          current === null
            ? 'border-brand-500 bg-brand-50 text-brand-700'
            : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-400',
        )}
      >
        {noneLabel}
      </button>
      {presets.map((preset) => (
        <button
          key={preset.value}
          type="button"
          title={preset.label}
          aria-label={`${title} ${preset.label}`}
          data-testid={`${testid}-${preset.label.toLowerCase()}`}
          onClick={() => onPick(preset.value)}
          style={{ backgroundColor: preset.value, color: headingTextColour(preset.value) }}
          className={cn(
            'grid size-6 place-items-center rounded-full border border-black/10',
            current === preset.value && 'ring-brand-500 ring-2 ring-offset-1',
          )}
        >
          {current === preset.value && <Check className="size-3" />}
        </button>
      ))}
      <label
        title="Any other colour"
        className={cn(
          'flex h-6 cursor-pointer items-center gap-1 rounded-full border border-slate-300 pr-2 pl-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-400',
          current && !isPreset && 'ring-brand-500 ring-2 ring-offset-1',
        )}
      >
        <input
          type="color"
          aria-label={`${title} custom colour`}
          data-testid={`${testid}-custom`}
          value={current ?? '#64748b'}
          onChange={(event) => onPick(event.target.value)}
          className="size-5 cursor-pointer rounded-full border-0 bg-transparent p-0"
        />
        {current && !isPreset ? current : 'Custom'}
      </label>
    </div>
  )
}
