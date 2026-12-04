import { parseLooseDate } from "./dates"
import { canonicalName } from "./seed-data"

export type NotebookRow = {
  line: number
  year: number | null
  dam: string
  damAlias?: string
  calf: string | null
  calfAlias?: string
  sire: string | null
  sireAlias?: string
  birthDate: string | null
  heightIn: number | null
  kind: "calf" | "no-calf"
  warnings: string[]
}

export type NotebookParse = {
  rows: NotebookRow[]
  errors: string[]
}

const NO_CALF = new Set(["-", "—", "–", "none", "no", "no calf", "n/a", "na"])

function parseHeight(raw: string): { value: number | null; warning?: string } {
  const s = raw.trim().toLowerCase().replace(/inches|inch|in\b|"/g, "").trim()
  if (!s || s === "-" || s === "—") return { value: null }
  const n = Number(s)
  if (!Number.isFinite(n) || n < 0) return { value: null, warning: `Height "${raw.trim()}" is not a number, so it was left blank.` }
  return { value: n }
}

function splitLine(line: string): string[] | null {
  if (line.includes("|")) return line.split("|").map((part) => part.trim())
  if (line.includes("\t")) return line.split("\t").map((part) => part.trim())
  if (line.includes(",")) return splitCsvLine(line)
  return null
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ""
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        current += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ",") {
      cells.push(current.trim())
      current = ""
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

/** A date like "Sept 19, 2021" splits on the comma into the date and the year. Put them back together. */
function rejoinDate(cells: string[]): string[] {
  if (cells.length >= 6 && /^[A-Za-z]+\s+\d{1,2}$/.test(cells[3]) && /^\d{4}$/.test(cells[4])) {
    return [cells[0], cells[1], cells[2], `${cells[3]}, ${cells[4]}`, cells[5] ?? ""]
  }
  return cells
}

function isHeader(cells: string[]): boolean {
  const joined = cells.map((cell) => cell.toLowerCase()).join(" ")
  return joined.includes("dam") && joined.includes("calf")
}

/**
 * Read a yearly calving page pasted as text.
 * Columns: dam, calf, sire, birth date, height in inches.
 * A calf of "-" is a year with no calf, stored later as a note.
 */
export function parseNotebook(text: string): NotebookParse {
  const rows: NotebookRow[] = []
  const errors: string[] = []
  let year: number | null = null

  const lines = text.split(/\r?\n/)
  lines.forEach((raw, index) => {
    const lineNo = index + 1
    const line = raw.trim()
    if (!line || line.startsWith("#") && !/year/i.test(line)) return

    const yearOnly = /^(?:#\s*)?(?:year\s*[:.]?\s*)?((?:19|20)\d{2})$/i.exec(line)
    if (yearOnly) {
      year = Number(yearOnly[1])
      return
    }

    const cells = splitLine(line.replace(/^#\s*/, ""))
    if (!cells) {
      errors.push(`Line ${lineNo}: could not split "${line}". Use commas, tabs, or | between dam, calf, sire, date, and height.`)
      return
    }
    if (isHeader(cells)) return
    if (cells.every((cell) => !cell)) return

    const columns = rejoinDate(cells)
    const [damRaw = "", calfRaw = "", sireRaw = "", dateRaw = "", heightRaw = ""] = columns
    if (!damRaw) {
      errors.push(`Line ${lineNo}: the dam is blank.`)
      return
    }

    const dam = canonicalName(damRaw)
    const warnings: string[] = []
    if (dam.aliasFrom) warnings.push(`Merged "${dam.aliasFrom}" into ${dam.name}.`)

    const calfToken = calfRaw.trim().toLowerCase()
    if (NO_CALF.has(calfToken)) {
      rows.push({
        line: lineNo,
        year,
        dam: dam.name,
        damAlias: dam.aliasFrom,
        calf: null,
        sire: null,
        birthDate: null,
        heightIn: null,
        kind: "no-calf",
        warnings,
      })
      return
    }

    if (!calfRaw.trim()) {
      errors.push(`Line ${lineNo}: calf is blank. Use - if ${dam.name} had no calf that year.`)
      return
    }

    const calf = canonicalName(calfRaw)
    if (calf.aliasFrom) warnings.push(`Merged calf "${calf.aliasFrom}" into ${calf.name}.`)
    const sire = sireRaw.trim() ? canonicalName(sireRaw) : null
    if (sire?.aliasFrom) warnings.push(`Merged sire "${sire.aliasFrom}" into ${sire.name}.`)

    let birthDate: string | null = null
    if (dateRaw.trim() && dateRaw.trim() !== "-" && dateRaw.trim() !== "—") {
      birthDate = parseLooseDate(dateRaw, year)
      if (!birthDate) warnings.push(`Could not read the date "${dateRaw.trim()}", so birth date was left blank.`)
    }

    const height = parseHeight(heightRaw)
    if (height.warning) warnings.push(height.warning)

    rows.push({
      line: lineNo,
      year,
      dam: dam.name,
      damAlias: dam.aliasFrom,
      calf: calf.name,
      calfAlias: calf.aliasFrom,
      sire: sire?.name ?? null,
      sireAlias: sire?.aliasFrom,
      birthDate,
      heightIn: height.value,
      kind: "calf",
      warnings,
    })
  })

  return { rows, errors }
}
