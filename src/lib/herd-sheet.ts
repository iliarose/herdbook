export const HERD_TEMPLATE = [
  "Name,Species,Sex,Breed,Tag,Birth Date,Status,Sire,Dam,Registered,Notes",
  "Clover,cattle,female,Mini Jersey,12,2024-04-02,active,Jack,Daisy,yes,First calf",
  "Bramble,goat,male,,4,2023-03-18,active,,,no,",
].join("\n")

export type HerdDraft = {
  name: string
  species: string
  sex: string
  breed: string
  tag: string
  birthDate: string
  status: string
  sire: string
  dam: string
  registered: string
  notes: string
}

const ALIASES: Record<keyof HerdDraft, string[]> = {
  name: ["name", "animal", "animal name"],
  species: ["species", "kind", "type"],
  sex: ["sex", "gender"],
  breed: ["breed"],
  tag: ["tag", "ear tag", "eartag", "tag number"],
  birthDate: ["birth date", "birthdate", "born", "dob", "date of birth"],
  status: ["status"],
  sire: ["sire", "father", "sire name"],
  dam: ["dam", "mother", "dam name"],
  registered: ["registered", "registration", "reg"],
  notes: ["notes", "note", "comments"],
}

function norm(value: string) {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ")
}

export function mapHerdHeaders(headers: string[]) {
  const used = new Set<number>()
  const index = {} as Record<keyof HerdDraft, number>
  for (const key of Object.keys(ALIASES) as (keyof HerdDraft)[]) {
    const at = headers.findIndex((header, i) => !used.has(i) && ALIASES[key].includes(norm(header)))
    index[key] = at
    if (at >= 0) used.add(at)
  }
  return index
}

function cell(row: string[], at: number) {
  return at >= 0 ? (row[at] || "").trim() : ""
}

export function normalizeBirthDate(raw: string) {
  const text = raw.trim()
  if (!text) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)
  if (!match) return text
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])
  return `${year}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`
}

export function draftsFromGrid(headers: string[], body: string[][]): HerdDraft[] {
  const index = mapHerdHeaders(headers)
  const rows: HerdDraft[] = []
  for (const line of body) {
    const name = cell(line, index.name)
    if (!name) continue
    rows.push({
      name,
      species: cell(line, index.species) || "cattle",
      sex: cell(line, index.sex) || "unknown",
      breed: cell(line, index.breed),
      tag: cell(line, index.tag),
      birthDate: normalizeBirthDate(cell(line, index.birthDate)),
      status: cell(line, index.status) || "active",
      sire: cell(line, index.sire),
      dam: cell(line, index.dam),
      registered: cell(line, index.registered),
      notes: cell(line, index.notes),
    })
  }
  return rows
}

export function splitSheet(grid: string[][]) {
  const rows = grid.map((row) => row.map((cellValue) => String(cellValue ?? "").trim())).filter((row) => row.some(Boolean))
  if (!rows.length) return { headers: [] as string[], body: [] as string[][] }
  return { headers: rows[0], body: rows.slice(1) }
}
