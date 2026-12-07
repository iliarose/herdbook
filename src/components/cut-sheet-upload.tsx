"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CUT_SHEET_MAX_BYTES, type ColumnRole, type CutDraft, rowsFromGrid, sumLb } from "@/lib/cut-sheet"

const ROLES: { value: ColumnRole; label: string }[] = [
  { value: "cut", label: "Cut name" },
  { value: "weight", label: "Weight" },
  { value: "packages", label: "Packages" },
  { value: "price", label: "Price" },
  { value: "notes", label: "Notes" },
  { value: "ignore", label: "Ignore" },
]

const cell = "h-10 bg-card text-base md:text-base"

export function CutSheetFields({ meatInputId }: { meatInputId?: string }) {
  const [fileName, setFileName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [body, setBody] = useState<string[][]>([])
  const [roles, setRoles] = useState<ColumnRole[]>([])
  const [rows, setRows] = useState<CutDraft[]>([])

  useEffect(() => {
    if (!meatInputId || !rows.length) return
    const input = document.getElementById(meatInputId) as HTMLInputElement | null
    if (!input || input.dataset.touched === "1") return
    input.value = String(sumLb(rows))
  }, [rows, meatInputId])

  function applyRoles(next: ColumnRole[]) {
    setRoles(next)
    setRows(rowsFromGrid(headers, body, next))
  }

  function changeRole(index: number, role: ColumnRole) {
    const next = roles.map((current, at) => {
      if (at === index) return role
      if (role !== "ignore" && current === role) return "ignore"
      return current
    })
    applyRoles(next)
  }

  function editRow(index: number, patch: Partial<CutDraft>) {
    setRows((current) => current.map((row, at) => (at === index ? { ...row, ...patch } : row)))
  }

  async function onFile(file: File | null) {
    setError(null)
    setRows([])
    setHeaders([])
    setBody([])
    setRoles([])
    setFileName(file?.name ?? null)
    if (!file) return
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setError("Use an .xlsx, .xls, or .csv file.")
      return
    }
    if (file.size > CUT_SHEET_MAX_BYTES) {
      setError("That file is over 5 MB. Export a smaller sheet and try again.")
      return
    }
    const { readCutSheet } = await import("@/lib/cut-sheet-file")
    const parsed = await readCutSheet(await file.arrayBuffer())
    if (!parsed.rows.length) {
      setError("No cut rows were found. Check the column mapping if the sheet has a header.")
    }
    setHeaders(parsed.headers)
    setBody(parsed.body)
    setRoles(parsed.roles)
    setRows(parsed.rows)
  }

  const total = sumLb(rows)

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="cut-sheet-file">Cut sheet</Label>
        <Input
          id="cut-sheet-file"
          className={cell}
          name="cut_sheet"
          type="file"
          accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
        />
        <p className="text-sm text-muted-foreground">Excel or CSV, up to 5 MB. Pounds are filled from the sheet. Change the total if you want a different number.</p>
      </div>
      {error ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {fileName && rows.length ? (
        <div className="grid gap-2" data-cut-preview>
          <p className="text-sm text-muted-foreground">{fileName}</p>
          <div className="flex flex-wrap gap-2">
            {headers.map((header, index) => (
              <label key={`${header}-${index}`} className="grid gap-1 text-xs text-muted-foreground">
                {header || `Column ${index + 1}`}
                <select
                  className="h-10 rounded-lg border border-input bg-card px-2 text-sm text-foreground"
                  value={roles[index] ?? "ignore"}
                  onChange={(event) => changeRole(index, event.target.value as ColumnRole)}
                >
                  {ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="py-1 pr-2 font-medium">Cut</th>
                  <th className="py-1 pr-2 font-medium">lb</th>
                  <th className="py-1 pr-2 font-medium">Pkgs</th>
                  <th className="py-1 pr-2 font-medium">Price</th>
                  <th className="py-1 pr-2 font-medium">Notes</th>
                  <th className="py-1 font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.cut}-${index}`}>
                    <td className="py-1 pr-2">
                      <Input className={cell} value={row.cut} onChange={(event) => editRow(index, { cut: event.target.value })} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input
                        className={cell}
                        inputMode="decimal"
                        value={row.lb ?? ""}
                        onChange={(event) => editRow(index, { lb: event.target.value === "" ? null : Number(event.target.value) })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <Input
                        className={cell}
                        inputMode="numeric"
                        value={row.packages ?? ""}
                        onChange={(event) => editRow(index, { packages: event.target.value === "" ? null : Number(event.target.value) })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <Input className={cell} value={row.price ?? ""} onChange={(event) => editRow(index, { price: event.target.value || null })} />
                    </td>
                    <td className="py-1 pr-2">
                      <Input className={cell} value={row.notes ?? ""} onChange={(event) => editRow(index, { notes: event.target.value || null })} />
                    </td>
                    <td className="py-1">
                      <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setRows((current) => current.filter((_, at) => at !== index))}>
                        Drop
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">Total {total} lb</p>
          <input type="hidden" name="cuts_json" value={JSON.stringify(rows)} />
        </div>
      ) : null}
    </div>
  )
}
