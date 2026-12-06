import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

const BUNDLE = /assets\/index-[\w-]+\.js/

/** The app bundle this page is running, read from its own script tag. */
function runningBundle(): string | null {
  for (const s of Array.from(document.querySelectorAll('script[src]')))
    if (BUNDLE.test(s.getAttribute('src') ?? '')) return s.getAttribute('src')!.match(BUNDLE)![0]
  return null
}

/**
 * A tab left open keeps running the version it loaded. Every few minutes, and
 * whenever the tab comes back into focus, compare with what the site serves
 * now and offer a reload. Production builds only.
 */
export function NewVersionBanner() {
  const [outdated, setOutdated] = useState(false)

  useEffect(() => {
    if (import.meta.env.DEV) return
    const mine = runningBundle()
    if (!mine) return
    let stopped = false
    const check = async () => {
      try {
        const html = await fetch(`/?v=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text())
        const live = html.match(BUNDLE)?.[0]
        if (!stopped && live && live !== mine) setOutdated(true)
      } catch {
        // offline: try again later
      }
    }
    const timer = window.setInterval(check, 5 * 60_000)
    const onFocus = () => document.visibilityState === 'visible' && void check()
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])

  if (!outdated) return null
  return (
    <div
      role="status"
      data-testid="new-version-banner"
      className="fixed bottom-4 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"
    >
      A new version of HRMS is available.
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-sm font-medium text-slate-900 hover:bg-slate-100"
        onClick={() => window.location.reload()}
      >
        <RefreshCw className="size-4" /> Reload
      </button>
    </div>
  )
}
