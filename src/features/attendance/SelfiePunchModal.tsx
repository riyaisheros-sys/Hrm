import { useEffect, useRef, useState } from 'react'
import { Camera, MapPin, RefreshCw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/auth-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { useAttendanceConfig, usePunch, type PunchResult } from './hooks'
import { getCurrentCoords, haversineMeters, todayInTz, type Coords } from './geo'

const REASON_TEXT: Record<string, string> = {
  out_of_radius:
    'Your device reports a location outside the office radius. If you are at the office, tap “Retry location” — the first reading is often imprecise.',
  already_punched_in: 'You are already punched in.',
  not_punched_in: 'You need to punch in first.',
  ip_not_allowed: 'Your network is not allowed for attendance.',
  previous_day_planning_incomplete:
    'Punching is locked: your last worked day isn’t fully planned. Cover all its working hours with slots, or ask an admin to unlock.',
}

/** Longest side of the stored selfie; small enough to upload fast on a weak connection. */
const SELFIE_MAX_PX = 480
/** Punch without waiting longer than this for the photo upload (it keeps going in the background). */
const UPLOAD_WAIT_MS = 15_000

async function captureSelfie(video: HTMLVideoElement | null): Promise<Blob> {
  const srcW = video?.videoWidth || 320
  const srcH = video?.videoHeight || 240
  const scale = Math.min(1, SELFIE_MAX_PX / Math.max(srcW, srcH))
  const w = Math.round(srcW * scale)
  const h = Math.round(srcH * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  if (video && video.videoWidth) {
    ctx.drawImage(video, 0, 0, w, h)
  } else {
    // Fallback if the camera frame isn't ready — keeps the punch flow working.
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fff'
    ctx.font = '14px sans-serif'
    ctx.fillText(`selfie ${new Date().toISOString()}`, 8, h / 2)
  }
  return new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b as Blob), 'image/jpeg', 0.75),
  )
}

export function SelfiePunchModal({
  type,
  onClose,
  onSuccess,
}: {
  type: 'in' | 'out'
  onClose: () => void
  onSuccess: (result: PunchResult) => void
}) {
  const { user } = useAuth()
  const { data: config } = useAttendanceConfig()
  const punch = usePunch()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [coords, setCoords] = useState<Coords | null>(null)
  const [locating, setLocating] = useState(true)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [askingPermission, setAskingPermission] = useState(false)
  const [locateStart, setLocateStart] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const waited = Math.max(0, Math.floor((now - locateStart) / 1000))
  const [result, setResult] = useState<PunchResult | null>(null)
  const [stage, setStage] = useState<'idle' | 'photo' | 'saving'>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  // The first reading inside the office radius is enough (same rule as the server).
  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
  }, [config])
  const locate = () =>
    getCurrentCoords({
      goodEnough: (c) => {
        const cfg = configRef.current
        if (!cfg) return false
        const d = haversineMeters(cfg.office_lat, cfg.office_lng, c.latitude, c.longitude)
        return d <= cfg.radius_meters + Math.min(c.accuracy ?? 0, cfg.location_accuracy_cap_m)
      },
      onWaitingForPermission: () => setAskingPermission(true),
    })

  useEffect(() => {
    if (!locating) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [locating])

  // Start the camera (best-effort) and acquire location on open.
  useEffect(() => {
    let active = true
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => {})
        }
      })
      .catch(() => {
        /* camera unavailable — punch still proceeds with a fallback frame */
      })

    locate()
      .then((c) => active && setCoords(c))
      .catch((e: Error) => active && setGeoError(e.message))
      .finally(() => {
        if (!active) return
        setLocating(false)
        setAskingPermission(false)
      })

    return () => {
      active = false
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  function retryLocation() {
    setLocateStart(Date.now())
    setNow(Date.now())
    setLocating(true)
    setGeoError(null)
    setResult(null)
    locate()
      .then((c) => setCoords(c))
      .catch((e: Error) => setGeoError(e.message))
      .finally(() => {
        setLocating(false)
        setAskingPermission(false)
      })
  }

  const distance =
    coords && config
      ? haversineMeters(config.office_lat, config.office_lng, coords.latitude, coords.longitude)
      : null
  // Mirror of the server rule: an imprecise fix may be off by its own accuracy
  // radius, so allow for it up to the configured cap.
  const allowance =
    config && coords ? Math.min(coords.accuracy ?? 0, config.location_accuracy_cap_m) : 0
  const outOfRadius =
    distance != null && config != null && distance > config.radius_meters + allowance

  async function handlePunch() {
    if (!coords || !config) {
      setGeoError('Location is required to punch.')
      return
    }
    // Client-side gate (server independently re-validates and is authoritative).
    if (outOfRadius) {
      setResult({
        ok: false,
        reason: 'out_of_radius',
        distance_m: Math.round(distance!),
        radius_m: config.radius_meters,
      })
      return
    }
    if (stage !== 'idle') return
    setResult(null)
    setSaveError(null)
    try {
      setStage('photo')
      const blob = await captureSelfie(videoRef.current)
      const workDate = todayInTz(config.timezone)
      const path = `${user!.id}/${workDate}/${crypto.randomUUID()}.jpg`
      // A slow upload must not hold up the punch: after the wait it finishes in the background.
      const uploaded = await Promise.race([
        supabase.storage
          .from('selfies')
          .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
          .then((r) => !r.error)
          .catch(() => false),
        new Promise<'slow'>((r) => setTimeout(() => r('slow'), UPLOAD_WAIT_MS)),
      ])

      setStage('saving')
      const res = await punch.mutateAsync({
        type,
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
        selfiePath: uploaded === false ? null : path,
      })
      setResult(res)
      if (res.ok) onSuccess(res)
    } catch (e) {
      setSaveError(
        `The punch was not saved: ${(e as Error).message || 'network error'}. Check your internet connection and try again.`,
      )
    } finally {
      setStage('idle')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={type === 'in' ? 'Punch In' : 'Punch Out'}
      testid="punch-modal"
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-xl bg-slate-900">
          <video
            ref={videoRef}
            data-testid="punch-video"
            autoPlay
            playsInline
            muted
            aria-label="Live selfie preview"
            className="aspect-video w-full object-cover"
          />
          <div className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white">
            <Camera className="size-4" />
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm" data-testid="punch-location">
          <MapPin className="size-4 text-slate-400" />
          {locating ? (
            <span className="flex items-center gap-2 text-slate-500" data-testid="locating">
              <Spinner className="size-3" />
              {askingPermission
                ? 'Allow location access in the browser prompt (next to the address bar)…'
                : 'Acquiring location…'}
              {waited >= 3 && <span className="tabular-nums text-slate-400">{waited}s</span>}
            </span>
          ) : geoError ? (
            <span className="text-red-600">{geoError}</span>
          ) : distance != null ? (
            <span className={outOfRadius ? 'text-red-600' : 'text-emerald-700'}>
              {Math.round(distance)} m from office (max {config?.radius_meters} m)
              {coords?.accuracy != null && (
                <span className="text-slate-400"> · accuracy ±{Math.round(coords.accuracy)} m</span>
              )}
            </span>
          ) : null}
          {!locating && (
            <button
              type="button"
              data-testid="retry-location"
              onClick={retryLocation}
              className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
            >
              <RefreshCw className="size-3" /> Retry location
            </button>
          )}
        </div>

        {result && !result.ok && (
          <div
            role="alert"
            data-testid="punch-error"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {REASON_TEXT[result.reason ?? ''] ?? 'Punch failed.'}
            {result.distance_m != null && ` (${result.distance_m} m away)`}
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            data-testid="punch-save-error"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {saveError}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="capture-punch-button"
            loading={stage !== 'idle'}
            disabled={locating || !!geoError}
            onClick={handlePunch}
          >
            {stage === 'idle' && <Camera className="size-4" />}
            {stage === 'photo'
              ? 'Uploading photo…'
              : stage === 'saving'
                ? 'Saving punch…'
                : `Capture & ${type === 'in' ? 'Punch In' : 'Punch Out'}`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
