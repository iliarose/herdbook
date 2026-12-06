import fs from "fs"
import path from "path"
import type { AsyncDb } from "./async-db"
import { parseCalvingLayout } from "./calving-layout"
import { NOTEBOOK_LOG } from "./seed-data"

type Draft = {
  name: string
  sex: "female" | "male" | "unknown"
  status: "active" | "deceased"
  statusNotes: string | null
  birthDate: string | null
  birthHeight: number | null
  currentHeight: number | null
  damName: string | null
  sireName: string | null
  notes: string[]
  isDam: boolean
  isHerdSire: boolean
}

function emptyDraft(name: string): Draft {
  return {
    name,
    sex: "unknown",
    status: "active",
    statusNotes: null,
    birthDate: null,
    birthHeight: null,
    currentHeight: null,
    damName: null,
    sireName: null,
    notes: [],
    isDam: false,
    isHerdSire: false,
  }
}

export function notebookPath() {
  return path.join(process.cwd(), "data", "cow-records.txt")
}

export async function seedFromNotebook(db: AsyncDb, text = fs.readFileSync(notebookPath(), "utf8")) {
  const parsed = parseCalvingLayout(text)
  if (parsed.errors.length) {
    throw new Error(`Calving notebook could not be read:\n${parsed.errors.join("\n")}`)
  }

  const herdKeys = new Set<string>()
  for (const row of parsed.calves) {
    herdKeys.add(row.calf.toLowerCase())
    herdKeys.add(row.dam.toLowerCase())
  }
  for (const row of parsed.noCalves) herdKeys.add(row.dam.toLowerCase())
  for (const row of parsed.heights) herdKeys.add(row.name.toLowerCase())
  for (const row of parsed.narratives) herdKeys.add(row.name.toLowerCase())

  const drafts = new Map<string, Draft>()
  const aliases = new Map<string, Set<string>>()
  const ensure = (name: string) => {
    const key = name.toLowerCase()
    let draft = drafts.get(key)
    if (!draft) {
      draft = emptyDraft(name)
      drafts.set(key, draft)
    }
    return draft
  }
  const rememberAlias = (name: string, alias?: string) => {
    if (!alias) return
    const set = aliases.get(name) ?? new Set<string>()
    set.add(alias)
    aliases.set(name, set)
  }

  for (const row of parsed.heights) {
    const draft = ensure(row.name)
    draft.isDam = true
    draft.currentHeight = row.inches
    rememberAlias(row.name, row.aliasFrom)
    if (row.passedYear) {
      draft.status = "deceased"
      draft.statusNotes = `Passed in ${row.passedYear} (written as '${row.passedText}'). No month or day.`
    }
  }

  for (const row of parsed.calves) {
    const calf = ensure(row.calf)
    calf.birthDate = row.birthDate
    calf.birthHeight = row.heightIn
    calf.damName = row.dam
    calf.sireName = row.sire
    if (row.heightIn === null) calf.notes.push("Birth height was not written on this row.")
    rememberAlias(row.calf, row.calfAlias)
    const dam = ensure(row.dam)
    dam.isDam = true
    rememberAlias(row.dam, row.damAlias)
    if (row.sire && herdKeys.has(row.sire.toLowerCase())) {
      ensure(row.sire).isHerdSire = true
    }
    for (const warning of row.warnings) calf.notes.push(warning)
  }

  for (const row of parsed.noCalves) {
    const dam = ensure(row.dam)
    dam.isDam = true
    rememberAlias(row.dam, row.damAlias)
  }

  for (const row of parsed.narratives) {
    const cow = ensure(row.name)
    cow.isDam = true
    cow.notes.push(row.text)
    rememberAlias(row.name, row.aliasFrom)
    if (/put her down|passed/i.test(row.text)) {
      cow.status = "deceased"
      const year = row.year ? ` in ${row.year}` : ""
      cow.statusNotes = `Put down${year}, shortly after giving birth. No month or day.`
    }
  }

  for (const [name, seen] of aliases) {
    const draft = drafts.get(name.toLowerCase())
    if (!draft) continue
    draft.notes.unshift(`Also written as ${[...seen].join(" and ")}.`)
  }

  for (const draft of drafts.values()) {
    if (draft.isDam) draft.sex = "female"
    else if (draft.isHerdSire) draft.sex = "male"
  }

  const now = new Date().toISOString()
  const insert = db.prepare(`
    INSERT INTO animals (
      name, species, sex, status, status_notes, birth_date, birth_height_in, current_height_in,
      dam_name, sire_name, notes, created_at, updated_at
    ) VALUES (
      @name, 'cattle', @sex, @status, @status_notes, @birth_date, @birth_height_in, @current_height_in,
      @dam_name, @sire_name, @notes, @created_at, @updated_at
    )
  `)
  const ids = new Map<string, number>()
  for (const draft of drafts.values()) {
    const result = await insert.run({
      name: draft.name,
      sex: draft.sex,
      status: draft.status,
      status_notes: draft.statusNotes,
      birth_date: draft.birthDate,
      birth_height_in: draft.birthHeight,
      current_height_in: draft.currentHeight,
      dam_name: draft.damName,
      sire_name: draft.sireName,
      notes: draft.notes.length ? draft.notes.join(" ") : null,
      created_at: now,
      updated_at: now,
    })
    ids.set(draft.name.toLowerCase(), Number(result.lastInsertRowid))
  }

  const link = db.prepare(`
    UPDATE animals
    SET dam_animal_id = @dam_id, sire_animal_id = @sire_id
    WHERE id = @id
  `)
  for (const draft of drafts.values()) {
    const id = ids.get(draft.name.toLowerCase())
    if (!id) continue
    await link.run({
      id,
      dam_id: draft.damName ? ids.get(draft.damName.toLowerCase()) ?? null : null,
      sire_id: draft.sireName ? ids.get(draft.sireName.toLowerCase()) ?? null : null,
    })
  }

  const note = db.prepare("INSERT INTO herd_notes (animal_id, year, note, source) VALUES (?, ?, ?, 'notebook')")
  for (const row of parsed.noCalves) {
    const id = ids.get(row.dam.toLowerCase())
    if (!id) continue
    const yearText = row.year ? ` in ${row.year}` : ""
    await note.run(id, row.year, `No calf${yearText}.`)
  }

  for (const row of parsed.narratives) {
    const id = ids.get(row.name.toLowerCase())
    if (!id) continue
    await note.run(id, row.year, row.text)
    if (/charis/i.test(row.text)) {
      await db.prepare(`
        INSERT INTO breedings (animal_id, bred_on, sire_name, notes, outcome)
        VALUES (?, NULL, 'Charis', ?, 'gave birth')
      `).run(
        id,
        `${row.text} No calf name, birth date, or birth height was written, so no calf was added. No calendar day was given.`,
      )
    }
  }

  const log = db.prepare("INSERT INTO import_log (kind, detail) VALUES (?, ?)")
  const names = [...drafts.values()].map((draft) => draft.name).sort((a, b) => a.localeCompare(b))
  log.run("source", `${names.length} cattle from the notebook: ${names.join(", ")}.`)
  for (const entry of NOTEBOOK_LOG) log.run(entry.kind, entry.detail)
  await db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', 'notebook-v2') ON CONFLICT(key) DO UPDATE SET value = 'notebook-v2'").run()
}
