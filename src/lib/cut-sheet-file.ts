import type { CutDraft } from "./cut-sheet"
import { guessRoles, rowsFromGrid, splitHeader } from "./cut-sheet"

export async function readCutSheet(data: ArrayBuffer): Promise<{ headers: string[]; body: string[][]; roles: ReturnType<typeof guessRoles>; rows: CutDraft[] }> {
  const XLSX = await import("xlsx")
  const book = XLSX.read(data, { type: "array" })
  const sheet = book.Sheets[book.SheetNames[0]]
  if (!sheet) return { headers: [], body: [], roles: [], rows: [] }
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as unknown[][]
  const cells = grid.map((row) => (Array.isArray(row) ? row : []).map((cell) => String(cell ?? "").trim()))
  const { headers, body } = splitHeader(cells)
  const roles = guessRoles(headers)
  return { headers, body, roles, rows: rowsFromGrid(headers, body, roles) }
}

export function sheetNameOk(name: string) {
  return /\.(xlsx|xls|csv)$/i.test(name)
}
