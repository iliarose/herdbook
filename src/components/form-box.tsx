"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import type { ActionResult } from "@/lib/actions"

export function FormBox({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  variant = "default",
  confirmMessage,
  onDone,
}: {
  action: (form: FormData) => Promise<ActionResult>
  children?: React.ReactNode
  submitLabel: string
  pendingLabel?: string
  variant?: "default" | "outline" | "destructive" | "secondary"
  confirmMessage?: string
  onDone?: () => void
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (confirmMessage && !window.confirm(confirmMessage)) return
        const form = event.currentTarget
        const data = new FormData(form)
        startTransition(async () => {
          const result = await action(data)
          if ("error" in result) {
            setError(result.error)
            setMessage(null)
            return
          }
          setError(null)
          setMessage(result.message ?? null)
          const details = form.closest("details")
          if (details) details.open = false
          onDone?.()
          if (result.href) router.push(result.href)
          else router.refresh()
        })
      }}
    >
      {children}
      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">{message}</p> : null}
      <Button type="submit" variant={variant} disabled={pending} className="h-11 px-4 text-base">
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  )
}
