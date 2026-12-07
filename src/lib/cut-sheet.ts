export const LB_PER_KG = 2.2046226218
export const GRAMS_PER_LB = 453.59237
export const CUT_SHEET_MAX_BYTES = 5 * 1024 * 1024

export type CutDraft = {
  cut: string
  lb: number | null
  packages: number | null
  price: string | null
  notes: string | null
}

export type ColumnRole = "ignore" | "cut" | "weight" | "packages" | "price" | "notes"

const ROLE_ORDER: ColumnRole[] = ["cut", "weight", "packages", "price", "notes"]

export function guessRole(header: string): ColumnRole {
  const text = header.trim().toLowerCase()
  if (!text) return "ignore"
  if (/package|pkg\b|qty|quantity|count|\bpcs\b|pieces/.test(text)) return "packages"
  if (/price|cost|\$|amount|charge/.test(text)) return "price"
  if (/note|comment|remark|memo/.test(text)) return "notes"
  if (/weight|\bwt\b|pound|\blbs?\b|\bkg\b|kilo|\bgrams?\b/.test(text)) return "weight"
  if (/^cut$|cut name|item|product|description|^name$/.test(text)) return "cut"
  return "ignore"
}

export function guessRoles(headers: string[]): ColumnRole[] {
  const roles = headers.map(guessRole)
  const seen = new Set<ColumnRole>()
  return roles.map((role) => {
    if (role === "ignore") return role
    if (seen.has(role)) return "ignore"
    seen.add(role)
    return role
  })
}

export function splitHeader(grid: string[][]): { headers: string[]; body: string[][] } {
  const rows = grid.map((row) => row.map((cell) => String(cell ?? "").trim())).filter((row) => row.some(Boolean))
  if (!rows.length) return { headers: [], body: [] }
  const roles = guessRoles(rows[0])
  if (roles.some((role) => role !== "ignore")) {
    return { headers: rows[0], body: rows.slice(1) }
  }
  return {
    headers: rows[0].map((_, index) => `Column ${index + 1}`),
    body: rows,
  }
}

function roundLb(value: number) {
  return Math.round(value * 1000) / 1000
}

export function weightToLb(raw: string, header = ""): number | null {
  const text = raw.trim().toLowerCase().replace(/,/g, "")
  if (!text) return null
  const match = text.match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const amount = Number(match[0])
  if (!Number.isFinite(amount)) return null
  const cellKg = /\bkg\b|kilo/.test(text)
  const cellGram = /\bgrams?\b|\bg\b/.test(text) && !cellKg
  const cellLb = /\blbs?\b|pounds?/.test(text)
  const headerText = header.toLowerCase()
  const headerKg = /\bkg\b|kilo/.test(headerText) && !/\blb|pound/.test(headerText)
  const headerGram = /\bgrams?\b/.test(headerText)
  if (cellGram || (headerGram && !cellLb && !cellKg)) return roundLb(amount / GRAMS_PER_LB)
  if (cellKg || (headerKg && !cellLb)) return roundLb(amount * LB_PER_KG)
  return roundLb(amount)
}

export function packagesFrom(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  const match = text.match(/\d+/)
  if (!match) return null
  return Number(match[0])
}

export function rowsFromGrid(headers: string[], body: string[][], roles: ColumnRole[]): CutDraft[] {
  const index = (role: ColumnRole) => roles.indexOf(role)
  const cutAt = index("cut")
  const weightAt = index("weight")
  const packagesAt = index("packages")
  const priceAt = index("price")
  const notesAt = index("notes")
  const weightHeader = weightAt >= 0 ? headers[weightAt] || "" : ""
  const rows: CutDraft[] = []
  for (const line of body) {
    const cut = cutAt >= 0 ? (line[cutAt] || "").trim() : ""
    if (!cut) continue
    rows.push({
      cut,
      lb: weightAt >= 0 ? weightToLb(line[weightAt] || "", weightHeader) : null,
      packages: packagesAt >= 0 ? packagesFrom(line[packagesAt] || "") : null,
      price: priceAt >= 0 && (line[priceAt] || "").trim() ? (line[priceAt] || "").trim() : null,
      notes: notesAt >= 0 && (line[notesAt] || "").trim() ? (line[notesAt] || "").trim() : null,
    })
  }
  return rows
}

export function sumLb(rows: CutDraft[]) {
  const total = rows.reduce((sum, row) => sum + (row.lb || 0), 0)
  return Math.round(total * 1000) / 1000
}

export function normalizeCuts(value: unknown): CutDraft[] | null {
  if (!Array.isArray(value)) return null
  const rows: CutDraft[] = []
  for (const item of value) {
    if (!item || typeof item !== "object") return null
    const record = item as Record<string, unknown>
    const cut = typeof record.cut === "string" ? record.cut.trim() : ""
    if (!cut) continue
    const lb = record.lb === null || record.lb === "" ? null : Number(record.lb)
    if (lb !== null && !Number.isFinite(lb)) return null
    const packages = record.packages === null || record.packages === "" ? null : Number(record.packages)
    if (packages !== null && (!Number.isFinite(packages) || !Number.isInteger(packages))) return null
    const price = typeof record.price === "string" && record.price.trim() ? record.price.trim() : null
    const notes = typeof record.notes === "string" && record.notes.trim() ? record.notes.trim() : null
    rows.push({ cut, lb, packages, price, notes })
  }
  return rows
}

export function cutsToCsv(rows: { cut: string; lb: number | null; packages: number | null; price: string | null; notes: string | null }[]) {
  const header = ["cut", "lb", "packages", "price", "notes"]
  const lines = rows.map((row) =>
    [row.cut, row.lb ?? "", row.packages ?? "", row.price ?? "", row.notes ?? ""]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  )
  return [header.join(","), ...lines].join("\n")
}

export { ROLE_ORDER }
