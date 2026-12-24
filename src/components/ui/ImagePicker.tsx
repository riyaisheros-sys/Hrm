import { useState } from 'react'
import { useToast } from '@/components/ui/toast-context'
import { Label } from '@/components/ui/Label'
import { FileInput } from '@/components/ui/FileInput'

/** Read an image file, shrink it to fit maxW × maxH, return a PNG data URL. */
async function imageDataUrl(file: File, maxW: number, maxH: number): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, maxW / bitmap.width, maxH / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * k))
  canvas.height = Math.max(1, Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** Pick an image (logo, signature, seal), shown with a preview and Remove. */
export function ImagePicker({
  id,
  label,
  hint,
  value,
  maxW,
  maxH,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  maxW: number
  maxH: number
  onChange: (dataUrl: string) => void
}) {
  const toast = useToast()
  const [files, setFiles] = useState<File[]>([])
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <FileInput
        id={id}
        testid={id}
        accept="image/png,image/jpeg,image/webp"
        files={files}
        hint={hint}
        onChange={(picked) => {
          setFiles(picked)
          if (picked[0])
            imageDataUrl(picked[0], maxW, maxH)
              .then(onChange)
              .catch(() => {
                setFiles([])
                toast.error('That file is not an image')
              })
        }}
      />
      {value && (
        <div className="mt-2 flex items-center gap-3">
          <img
            src={value}
            alt={label}
            className="max-h-14 max-w-40 rounded border border-slate-200 bg-white object-contain p-1"
          />
          <button
            type="button"
            className="text-xs text-red-600 hover:underline"
            onClick={() => {
              onChange('')
              setFiles([])
            }}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  )
}
