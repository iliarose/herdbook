"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { HERD_TEMPLATE, type HerdDraft } from "@/lib/herd-sheet"
import { importSpreadsheet } from "@/lib/actions"

const cell = "h-10 bg-card text-base md:text-base"

export function HerdImport() {
  const router = useRouter()
  const [rows, setRows] = useState<HerdDraft[]>([])
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function downloadTemplate() {
    const blob = new Blob([HERD_TEMPLATE], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "herd-template.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  async function onFile(file: File | null) {
    setError(null)
    setMessage(null)
    setRows([])
    if (!file) return
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setError("Use an .xlsx, .xls, or .csv file.")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("That file is over 5 MB.")
      return
    }
    const { readHerdSheet } = await import("@/lib/herd-sheet-file")
    const parsed = await readHerdSheet(await file.arrayBuffer())
    if (!parsed.length) setError("No animal rows were found. The first row should be the column names.")
    setRows(parsed)
  }

  function edit(index: number, key: keyof HerdDraft, value: string) {
    setRows((current) => current.map((row, at) => (at === index ? { ...row, [key]: value } : row)))
  }

  async function save() {
    setPending(true)
    setError(null)
    const result = await importSpreadsheet(rows)
    setPending(false)
    if ("error" in result) {
      setError(result.error)
      return
    }
    setMessage(result.message ?? "Imported.")
    setRows([])
    router.refresh()
  }

  return (
    <section className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10" data-herd-import>
      <div>
        <h2 className="text-xl">Import from spreadsheet</h2>
        <p className="mt-1 text-sm text-muted-foreground">Excel or CSV. Check the rows before they are saved to your book.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 px-4" onClick={downloadTemplate}>
          Download sample template (.csv)
        </Button>
      </div>
      <Input className={cell} type="file" accept=".xlsx,.xls,.csv" aria-label="Herd spreadsheet" onChange={(event) => void onFile(event.target.files?.[0] ?? null)} />
      {error ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {message ? <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">{message}</p> : null}
      {rows.length ? (
        <div className="grid gap-2" data-herd-preview>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead>
                <tr className="text-muted-foreground">
                  {["Name", "Species", "Sex", "Breed", "Tag", "Birth", "Status", "Sire", "Dam", "Registered", "Notes"].map((label) => (
                    <th key={label} className="py-1 pr-2 font-medium">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.name}-${index}`}>
                    {(
                      [
                        ["name", row.name],
                        ["species", row.species],
                        ["sex", row.sex],
                        ["breed", row.breed],
                        ["tag", row.tag],
                        ["birthDate", row.birthDate],
                        ["status", row.status],
                        ["sire", row.sire],
                        ["dam", row.dam],
                        ["registered", row.registered],
                        ["notes", row.notes],
                      ] as [keyof HerdDraft, string][]
                    ).map(([key, value]) => (
                      <td key={key} className="py-1 pr-2">
                        <Input className={cell} value={value} onChange={(event) => edit(index, key, event.target.value)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button type="button" className="h-11 px-4" disabled={pending} onClick={() => void save()}>
            {pending ? "Saving…" : `Save ${rows.length} animals`}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
