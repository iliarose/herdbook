import { draftsFromGrid, splitSheet, type HerdDraft } from "./herd-sheet"

export async function readHerdSheet(data: ArrayBuffer): Promise<HerdDraft[]> {
  const XLSX = await import("xlsx")
  const book = XLSX.read(data, { type: "array" })
  const sheet = book.Sheets[book.SheetNames[0]]
  if (!sheet) return []
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as unknown[][]
  const cells = grid.map((row) => (Array.isArray(row) ? row : []).map((cell) => String(cell ?? "").trim()))
  const { headers, body } = splitSheet(cells)
  return draftsFromGrid(headers, body)
}
