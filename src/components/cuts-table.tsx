"use client"

import { Button } from "@/components/ui/button"
import { cutsToCsv } from "@/lib/cut-sheet"
import type { ButcherCut } from "@/lib/types"

export function CutsTable({ rows, sheetName, animalId }: { rows: ButcherCut[]; sheetName: string | null; animalId: number }) {
  if (!rows.length && !sheetName) return null
  const totalLb = Math.round(rows.reduce((sum, row) => sum + (row.lb || 0), 0) * 1000) / 1000
  const packages = rows.reduce((sum, row) => sum + (row.packages || 0), 0)

  function exportCsv() {
    const csv = cutsToCsv(rows)
    const blob = new Blob([csv], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "cut-sheet.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid gap-3" data-cuts-table>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg">Cuts</h3>
        <div className="flex flex-wrap gap-2">
          {rows.length ? (
            <Button type="button" variant="outline" className="h-10 px-3" onClick={exportCsv}>
              Export CSV
            </Button>
          ) : null}
          {sheetName ? (
            <a className="inline-flex h-10 items-center rounded-lg bg-secondary px-3 text-sm font-medium text-secondary-foreground" href={`/api/cut-sheet/${animalId}`}>
              Download {sheetName}
            </a>
          ) : null}
        </div>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th className="py-1 pr-3 font-medium">Cut</th>
                <th className="py-1 pr-3 font-medium">lb</th>
                <th className="py-1 pr-3 font-medium">Pkgs</th>
                <th className="py-1 pr-3 font-medium">Price</th>
                <th className="py-1 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="py-2 pr-3">{row.cut}</td>
                  <td className="py-2 pr-3">{row.lb ?? ""}</td>
                  <td className="py-2 pr-3">{row.packages ?? ""}</td>
                  <td className="py-2 pr-3">{row.price ?? ""}</td>
                  <td className="py-2">{row.notes ?? ""}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-medium">
                <td className="py-2 pr-3">Total</td>
                <td className="py-2 pr-3">{totalLb}</td>
                <td className="py-2 pr-3">{packages || ""}</td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">The original file is saved. No cut rows were stored.</p>
      )}
    </div>
  )
}
