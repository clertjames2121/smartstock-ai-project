import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../../services/api.js'

// Loads one report from the backend and keeps track of loading / error / data.
//   load     async function that returns the report data
//   deps     a text that changes when the report must be reloaded (dates, Refresh button)
//   enabled  false = do not load (for example when the chosen dates are not valid)
// Only the newest request may change the screen, so a slow old answer can never replace a newer one.
export default function useReport(load, deps, enabled = true) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const latest = useRef(0)
  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load })

  const run = useCallback(async () => {
    const id = ++latest.current
    setLoading(true)
    setError('')
    try {
      const result = await loadRef.current()
      if (id !== latest.current) return
      setData(result)
    } catch (err) {
      if (id !== latest.current) return
      setData(null)
      setError(getErrorMessage(err))
    } finally {
      if (id === latest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (enabled) run()
    return () => { latest.current++ } // leaving the page or changing dates: ignore any answer still on its way
  }, [deps, enabled, run])

  return { data, loading, error, retry: run }
}
