import assert from "node:assert/strict"
import test from "node:test"
import * as XLSX from "xlsx"
import { readCutSheet } from "./cut-sheet-file"
import { guessRoles, rowsFromGrid, sumLb, weightToLb } from "./cut-sheet"

function workbook(rows: string[][], bookType: "xlsx" | "xls" | "csv") {
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  if (bookType === "csv") {
    return new TextEncoder().encode(XLSX.utils.sheet_to_csv(sheet)).buffer
  }
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, "Cuts")
  return XLSX.write(book, { type: "array", bookType }) as ArrayBuffer
}

const sample = [
  ["Cut", "Weight (kg)", "Packages", "Price", "Notes"],
  ["Ribeye", "1.5", "2", "18.00", "vac pack"],
  ["Ground", "2 lb", "1", "", "family pack"],
  ["Stew", "500 g", "4", "9.50", ""],
]

test("column detection and kilogram conversion", () => {
  const headers = sample[0]
  assert.deepEqual(guessRoles(headers), ["cut", "weight", "packages", "price", "notes"])
  assert.equal(weightToLb("1.5", "Weight (kg)"), 3.307)
  assert.equal(weightToLb("2 lb", "Weight (kg)"), 2)
  assert.equal(weightToLb("500 g", "Weight (kg)"), 1.102)
  const rows = rowsFromGrid(headers, sample.slice(1), guessRoles(headers))
  assert.equal(rows[0].cut, "Ribeye")
  assert.equal(rows[0].lb, 3.307)
  assert.equal(rows[0].packages, 2)
  assert.equal(rows[0].price, "18.00")
  assert.equal(rows[0].notes, "vac pack")
  assert.equal(rows[1].lb, 2)
  assert.equal(sumLb(rows), 6.409)
})

test("xlsx, xls, and csv cut sheets parse the same cuts", async () => {
  for (const kind of ["xlsx", "xls", "csv"] as const) {
    const parsed = await readCutSheet(workbook(sample, kind))
    assert.equal(parsed.rows.length, 3, kind)
    assert.equal(parsed.rows[0].cut, "Ribeye", kind)
    assert.equal(parsed.rows[0].lb, 3.307, kind)
    assert.equal(parsed.rows[2].packages, 4, kind)
    assert.equal(parsed.rows[2].notes, null, kind)
  }
})
