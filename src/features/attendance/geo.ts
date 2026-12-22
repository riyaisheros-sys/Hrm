export interface Coords {
  latitude: number
  longitude: number
  accuracy?: number
}

const GEO_ERROR_TEXT: Record<number, string> = {
  1: 'Location permission is blocked. Allow location access for this site in your browser settings, then retry.',
  2: 'Your device could not determine its location. Turn on location services / Wi-Fi and retry.',
  3: 'Getting your location took too long. Retry — moving near a window or turning on Wi-Fi helps.',
}
const DEADLINE_TEXT =
  'Location did not arrive in 30 seconds. If the browser is asking for location access (next to the address bar), click Allow, then tap Retry location. Turning on Wi-Fi helps on laptops.'

// A fix this precise is good enough to stop waiting for a better one.
const GOOD_ACCURACY_M = 30
const HIGH_ACCURACY_WINDOW_MS = 12_000
const QUICK_FIX_TIMEOUT_MS = 15_000
/** Browsers wait without limit while their permission prompt is unanswered. */
const OVERALL_DEADLINE_MS = 30_000

function toCoords(pos: GeolocationPosition): Coords {
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
  }
}

export interface LocateOptions {
  /** Stop waiting as soon as a reading satisfies this, e.g. it is already inside the office radius. */
  goodEnough?: (c: Coords) => boolean
  /** The browser is asking the user to allow location. */
  onWaitingForPermission?: () => void
}

/**
 * Locate the device (requires HTTPS). A quick, possibly cached, network reading
 * and a precise GPS watch run side by side; the first reading that is precise
 * enough, or that `goodEnough` accepts, wins. After the precise window the best
 * reading so far is used, and nothing waits longer than 30 seconds.
 */
export function getCurrentCoords(opts: LocateOptions = {}): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation is not supported on this device/browser.'))
      return
    }
    let best: Coords | null = null
    let done = false
    let watchId: number | null = null
    let failures = 0
    const timers: Array<ReturnType<typeof setTimeout>> = []

    const stop = () => {
      done = true
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      timers.forEach(clearTimeout)
    }
    const succeed = (c: Coords) => {
      if (done) return
      stop()
      resolve(c)
    }
    const fail = (message: string) => {
      if (done) return
      stop()
      reject(new Error(message))
    }
    const consider = (pos: GeolocationPosition) => {
      if (done) return
      const c = toCoords(pos)
      if (!best || (c.accuracy ?? Infinity) < (best.accuracy ?? Infinity)) best = c
      if ((c.accuracy ?? Infinity) <= GOOD_ACCURACY_M || opts.goodEnough?.(c)) succeed(c)
    }
    const failed = (err: GeolocationPositionError) => {
      if (done) return
      if (err.code === 1) return fail(GEO_ERROR_TEXT[1])
      // Both requests failed and nothing arrived: say why instead of waiting.
      failures += 1
      if (failures >= 2 && !best) fail(GEO_ERROR_TEXT[err.code] ?? err.message ?? 'Could not get location.')
    }

    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => {
        if (p.state === 'denied') fail(GEO_ERROR_TEXT[1])
        else if (p.state === 'prompt') opts.onWaitingForPermission?.()
      })
      .catch(() => {})

    // Quick reading (a recent one is reused), usually within a second or two.
    navigator.geolocation.getCurrentPosition(consider, failed, {
      enableHighAccuracy: false,
      timeout: QUICK_FIX_TIMEOUT_MS,
      maximumAge: 60_000,
    })
    // Precise reading, which sharpens over a few seconds.
    let watchFailed = false
    watchId = navigator.geolocation.watchPosition(
      consider,
      (err) => {
        if (watchFailed && err.code !== 1) return
        watchFailed = true
        failed(err)
      },
      { enableHighAccuracy: true, timeout: HIGH_ACCURACY_WINDOW_MS, maximumAge: 0 },
    )

    timers.push(
      setTimeout(() => {
        if (best) succeed(best)
      }, HIGH_ACCURACY_WINDOW_MS),
      setTimeout(() => (best ? succeed(best) : fail(DEADLINE_TEXT)), OVERALL_DEADLINE_MS),
    )
  })
}

/** Haversine distance in metres (mirror of the server-side check for display). */
export function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/** Current date (YYYY-MM-DD) in the given IANA timezone. */
export function todayInTz(tz = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h}h ${m}m`
}
