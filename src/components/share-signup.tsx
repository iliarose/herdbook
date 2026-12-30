"use client"

import { useState } from "react"

export function ShareSignup() {
  const [note, setNote] = useState<string | null>(null)
  const [fallback, setFallback] = useState<string | null>(null)

  async function copy() {
    const url = `${window.location.origin}/signup`
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable")
      await navigator.clipboard.writeText(url)
      setFallback(null)
      setNote("Link copied!")
    } catch {
      setNote(null)
      setFallback(url)
    }
  }

  return (
    <div className="grid justify-items-end gap-1">
      <button
        type="button"
        className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted"
        onClick={() => void copy()}
      >
        Share Sign-Up Link
      </button>
      {note ? <p className="px-3 text-xs text-primary">{note}</p> : null}
      {fallback ? <p className="max-w-48 break-all px-3 text-xs text-muted-foreground">{fallback}</p> : null}
    </div>
  )
}
