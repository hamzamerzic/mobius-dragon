/** What the owner chose on the app's page, kept in the app's storage. */
import { useCallback, useEffect, useState } from 'react'

const KEY = 'settings.json'
const DEFAULTS = { comesOut: true }

/** `settings` is null until it has been read. */
export function useSettings() {
  const [settings, setSettings] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const store = window.mobius?.storage
    let live = true
    const take = saved => { if (live) setSettings({ ...DEFAULTS, ...saved }) }
    if (!store) { take(null); return undefined }
    store.get(KEY).then(take, () => take(null))
    const stop = store.subscribe(KEY, take)
    return () => { live = false; stop?.() }
  }, [])
  const change = useCallback(async next => {
    const before = settings
    setSettings({ ...before, ...next })
    setFailed(false)
    try {
      await window.mobius.storage.set(KEY, { ...before, ...next })
    } catch {
      setSettings(before)
      setFailed(true)
    }
  }, [settings])
  return { settings, change, failed }
}
