import { useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'

/**
 * "Take photo" button: opens the device camera (back camera on phones), lets
 * the user capture and retake, and hands back a JPEG File. Where the browser
 * cannot open a live camera it falls back to the phone's own camera picker.
 */
export function CameraCaptureButton({
  onCapture,
  label = 'Take photo',
  testid = 'camera-capture',
  fileName = 'photo',
}: {
  onCapture: (file: File) => void
  label?: string
  testid?: string
  fileName?: string
}) {
  const [open, setOpen] = useState(false)
  const fallbackRef = useRef<HTMLInputElement>(null)
  const canStream = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
  return (
    <>
      <button
        type="button"
        data-testid={testid}
        onClick={() => (canStream ? setOpen(true) : fallbackRef.current?.click())}
        className="hover:border-brand-300 hover:text-brand-700 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm"
      >
        <Camera className="size-4" /> {label}
      </button>
      <input
        ref={fallbackRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onCapture(f)
          e.target.value = ''
        }}
      />
      {open && (
        <CameraModal
          fileName={fileName}
          onClose={() => setOpen(false)}
          onCapture={(f) => {
            onCapture(f)
            setOpen(false)
          }}
          onFallback={() => {
            setOpen(false)
            fallbackRef.current?.click()
          }}
        />
      )}
    </>
  )
}

function CameraModal({
  fileName,
  onClose,
  onCapture,
  onFallback,
}: {
  fileName: string
  onClose: () => void
  onCapture: (file: File) => void
  onFallback: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } } })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        if (videoRef.current) {
          videoRef.current.srcObject = s
          void videoRef.current.play().catch(() => {})
        }
      })
      .catch((e: Error) => {
        if (!cancelled)
          setError(
            e.name === 'NotAllowedError'
              ? 'Camera access was blocked. Allow the camera in the browser (next to the address bar) or choose a file instead.'
              : 'The camera could not be opened on this device.',
          )
      })
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  useEffect(
    () => () => {
      if (shot) URL.revokeObjectURL(shot.url)
    },
    [shot],
  )

  function capture() {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    // Bills stay readable at 1600 px on the long side.
    const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(v.videoWidth * k)
    canvas.height = Math.round(v.videoHeight * k)
    canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (blob) setShot({ url: URL.createObjectURL(blob), blob })
      },
      'image/jpeg',
      0.85,
    )
  }

  return (
    <Modal open onClose={onClose} title="Take a photo" testid="camera-modal">
      <div className="space-y-3">
        {error ? (
          <div className="space-y-3">
            <p className="text-sm text-red-600" data-testid="camera-error">
              {error}
            </p>
            <Button variant="outline" onClick={onFallback}>
              Use the phone camera / choose a file
            </Button>
          </div>
        ) : (
          <>
            <div className="overflow-hidden rounded-lg bg-slate-900">
              {shot ? (
                <img src={shot.url} alt="Captured" className="max-h-[60vh] w-full object-contain" />
              ) : (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="max-h-[60vh] w-full object-contain"
                />
              )}
            </div>
            <div className="flex justify-end gap-2">
              {shot ? (
                <>
                  <Button variant="outline" onClick={() => setShot(null)}>
                    <RefreshCw className="size-4" /> Retake
                  </Button>
                  <Button
                    data-testid="camera-use-photo"
                    onClick={() =>
                      onCapture(
                        new File([shot.blob], `${fileName}-${Date.now()}.jpg`, {
                          type: 'image/jpeg',
                        }),
                      )
                    }
                  >
                    Use photo
                  </Button>
                </>
              ) : (
                <Button data-testid="camera-shoot" onClick={capture}>
                  <Camera className="size-4" /> Capture
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
