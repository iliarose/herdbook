"use client"

import { Button } from "@/components/ui/button"

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid gap-3 py-10">
      <h1 className="text-2xl">The book didn’t open</h1>
      <p className="text-sm text-muted-foreground">{error.message || "Something went wrong reading the herd."}</p>
      <Button type="button" className="h-11 w-fit px-4" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  )
}
