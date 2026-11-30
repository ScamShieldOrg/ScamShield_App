"use client"
import { useEffect, useReducer, useState, useCallback } from "react"
import { incidentError } from "../services/partner-incident.service"
// Results are tied to the request identity; focus/pageshow invalidate previously visible cases.
export function useIncidentResource<T>(key: string, load: () => Promise<T>) {
  const [revision, refresh] = useReducer((n: number) => n + 1, 0)
  const [snapshot, setSnapshot] = useState<{
    key: string
    revision: number
    value?: T
    error?: string
  } | null>(null)
  useEffect(() => {
    let live = true
    let generation = 0
    function fetch() {
      const current = ++generation
      void load()
        .then((value) => {
          if (live && current === generation)
            setSnapshot({ key, revision, value })
        })
        .catch((error) => {
          if (live && current === generation)
            setSnapshot({ key, revision, error: incidentError(error) })
        })
    }
    function invalidate() {
      // Revalidate access without destroying an in-progress evidence form on file-picker focus.
      // A failed access check replaces the snapshot and removes all protected content.
      fetch()
    }
    fetch()
    window.addEventListener("focus", invalidate)
    window.addEventListener("pageshow", invalidate)
    return () => {
      live = false
      window.removeEventListener("focus", invalidate)
      window.removeEventListener("pageshow", invalidate)
    }
  }, [key, load, revision])
  const retry = useCallback(() => {
    setSnapshot(null)
    refresh()
  }, [])
  const current =
    snapshot?.key === key && snapshot.revision === revision ? snapshot : null
  return { data: current?.value, error: current?.error, retry }
}
