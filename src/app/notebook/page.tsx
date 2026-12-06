import Link from "next/link"
import { listImportLog } from "@/lib/db"

const headings: Record<string, string> = {
  source: "Where the animals came from",
  merge: "Names merged",
  interpretation: "How a blank was read",
  unclear: "Left blank on purpose",
}

export default async function NotebookPage() {
  const entries = await listImportLog()
  const groups = ["source", "merge", "interpretation", "unclear"]
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl">Notebook notes</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Everything below is a decision made while loading the book. Nothing here is a calf, date, or height that was not written down.
        </p>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No import notes yet.</p>
      ) : (
        groups.map((kind) => {
          const rows = entries.filter((entry) => entry.kind === kind)
          if (!rows.length) return null
          return (
            <section key={kind} className="grid gap-2">
              <h2 className="text-xl">{headings[kind] ?? kind}</h2>
              <ul className="grid gap-2">
                {rows.map((entry) => (
                  <li key={entry.id} className="rounded-xl bg-card px-4 py-3 text-sm leading-relaxed ring-1 ring-foreground/10">
                    {entry.detail}
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      )}
      <Link href="/data" className="text-sm text-primary underline-offset-4 hover:underline">
        Paste yearly pages or import a CSV
      </Link>
    </div>
  )
}
