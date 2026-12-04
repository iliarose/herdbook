import { parseCsv, toCsv } from "./csv"
import { isIsoDate } from "./dates"
import {
  findAnimalsByName,
  getDb,
  listAnimals,
  listBreedings,
  listHeats,
  listHooves,
  listNotes,
  listTreatments,
  listVaccines,
  nowStamp,
  settingFor,
} from "./db"
import { parseNotebook, type NotebookRow } from "./notebook"
import { isHalter, isSex, isSpecies, isStatus } from "./species"
import type { A2Status, Animal, PolledStatus, Species } from "./types"

const ANIMAL_COLUMNS = [
  "record_type",
  "name",
  "species",
  "tag",
  "sex",
  "breed",
  "registered",
  "association",
  "registration_number",
  "birth_date",
  "birth_height_in",
  "birth_weight",
  "color_notes",
  "status",
  "status_date",
  "status_notes",
  "buyer",
  "sale_price",
  "a2_status",
  "polled_status",
  "no_vaccines",
  "sire",
  "dam",
  "current_height_in",
  "notes",
  "halter_status",
  "halter_age_days",
] as const

const EVENT_COLUMNS = [
  "record_type",
  "name",
  "species",
  "event_name",
  "dose",
  "event_date",
  "route",
  "event_notes",
  "withdrawal_date",
  "cycle_days",
  "gestation_days",
  "interval_days",
  "sire_of_breeding",
  "outcome",
  "year",
] as const

export type ImportResult = {
  animalsCreated: number
  animalsUpdated: number
  eventsCreated: number
  eventsSkipped: number
  warnings: string[]
}

function blank(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? ""
  return trimmed ? trimmed : null
}

function boolish(value: string | undefined): number | null {
  const text = value?.trim().toLowerCase()
  if (!text) return null
  if (["1", "true", "yes", "y"].includes(text)) return 1
  if (["0", "false", "no", "n"].includes(text)) return 0
  return null
}

function dateOrWarn(value: string | null, label: string, result: ImportResult): string | null {
  if (!value) return null
  if (isIsoDate(value)) return value
  result.warnings.push(`${label} "${value}" must be YYYY-MM-DD.`)
  return null
}

function numOrNull(value: string | undefined): number | null {
  const text = value?.trim()
  if (!text) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

export function exportHerdCsv(): string {
  const animals = listAnimals()
  const byId = new Map(animals.map((animal) => [animal.id, animal]))
  const rows: Record<string, string | number | null>[] = animals.map((animal) => ({
    record_type: "animal",
    name: animal.name,
    species: animal.species,
    tag: animal.tag,
    sex: animal.sex,
    breed: animal.breed,
    registered: animal.registered,
    association: animal.association,
    registration_number: animal.registration_number,
    birth_date: animal.birth_date,
    birth_height_in: animal.birth_height_in,
    birth_weight: animal.birth_weight,
    color_notes: animal.color_notes,
    status: animal.status,
    status_date: animal.status_date,
    status_notes: animal.status_notes,
    buyer: animal.buyer,
    sale_price: animal.sale_price,
    a2_status: animal.a2_status,
    polled_status: animal.polled_status,
    no_vaccines: animal.no_vaccines,
    sire: animal.sire_animal_id ? byId.get(animal.sire_animal_id)?.name ?? animal.sire_name : animal.sire_name,
    dam: animal.dam_animal_id ? byId.get(animal.dam_animal_id)?.name ?? animal.dam_name : animal.dam_name,
    current_height_in: animal.current_height_in,
    notes: animal.notes,
    halter_status: animal.halter_status,
    halter_age_days: animal.halter_age_days,
  }))
  if (!rows.length) {
    return `${ANIMAL_COLUMNS.join(",")}\n`
  }
  return toCsv(rows)
}

export function exportRecordsCsv(): string {
  const animals = new Map(listAnimals().map((animal) => [animal.id, animal]))
  const rows: Record<string, string | number | null>[] = []
  const base = (animalId: number) => {
    const animal = animals.get(animalId)
    return {
      name: animal?.name ?? "",
      species: animal?.species ?? "",
    }
  }
  for (const row of listTreatments()) {
    rows.push({
      record_type: "treatment",
      ...base(row.animal_id),
      event_name: row.name,
      dose: row.dose,
      event_date: row.given_on,
      route: row.route,
      event_notes: row.notes,
      withdrawal_date: row.withdrawal_date,
    })
  }
  for (const row of listVaccines()) {
    rows.push({
      record_type: "vaccine",
      ...base(row.animal_id),
      event_name: row.name,
      event_date: row.given_on,
      event_notes: row.notes,
    })
  }
  for (const row of listHeats()) {
    rows.push({
      record_type: "heat",
      ...base(row.animal_id),
      event_date: row.observed_on,
      cycle_days: row.cycle_days,
      event_notes: row.notes,
    })
  }
  for (const row of listBreedings()) {
    rows.push({
      record_type: "breeding",
      ...base(row.animal_id),
      event_date: row.bred_on,
      sire_of_breeding: row.sire_name,
      gestation_days: row.gestation_days,
      event_notes: row.notes,
      outcome: row.outcome,
    })
  }
  for (const row of listHooves()) {
    rows.push({
      record_type: "hoof",
      ...base(row.animal_id),
      event_date: row.trimmed_on,
      interval_days: row.interval_days,
      event_notes: row.notes,
    })
  }
  for (const row of listNotes()) {
    const animal = row.animal_id ? animals.get(row.animal_id) : undefined
    rows.push({
      record_type: "note",
      name: animal?.name ?? "",
      species: animal?.species ?? "",
      event_notes: row.note,
      year: row.year,
    })
  }
  if (!rows.length) return `${EVENT_COLUMNS.join(",")}\n`
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
  const normalized = rows.map((row) => {
    const filled: Record<string, string | number | null> = {}
    for (const header of headers) filled[header] = (row[header] ?? null) as string | number | null
    return filled
  })
  return toCsv(normalized)
}

function resolveParent(name: string | null, species: Species, warnings: string[], label: string) {
  if (!name) return { id: null as number | null, name: null as string | null }
  const matches = findAnimalsByName(name, species)
  if (matches.length === 1) return { id: matches[0].id, name: matches[0].name }
  if (matches.length > 1) {
    warnings.push(`${label} "${name}" matches more than one ${species}, so it was left as typed text.`)
  }
  return { id: null, name }
}

export function importHerdCsv(text: string): ImportResult {
  const records = parseCsv(text)
  const result: ImportResult = {
    animalsCreated: 0,
    animalsUpdated: 0,
    eventsCreated: 0,
    eventsSkipped: 0,
    warnings: [],
  }
  if (!records.length) {
    result.warnings.push("The file has no rows.")
    return result
  }

  const db = getDb()
  const now = nowStamp()
  const animalRows = records.filter((row) => (row.record_type || "animal").trim().toLowerCase() === "animal" || !row.record_type)
  const eventRows = records.filter((row) => {
    const type = (row.record_type || "").trim().toLowerCase()
    return type && type !== "animal"
  })

  const applyAnimals = db.transaction(() => {
    for (const row of animalRows) {
      const name = blank(row.name)
      const speciesRaw = blank(row.species)?.toLowerCase()
      if (!name || !speciesRaw || !isSpecies(speciesRaw)) {
        result.warnings.push(`Skipped a row with name "${row.name ?? ""}" because name and species are required.`)
        continue
      }
      const species = speciesRaw
      const matches = findAnimalsByName(name, species)
      if (matches.length > 1) {
        result.warnings.push(`Skipped ${name} (${species}) because more than one animal has that name.`)
        continue
      }
      const sexRaw = blank(row.sex)?.toLowerCase()
      const statusRaw = blank(row.status)?.toLowerCase()
      const halterRaw = blank(row.halter_status)?.toLowerCase()
      const sex = sexRaw && isSex(sexRaw) ? sexRaw : "unknown"
      const status = statusRaw && isStatus(statusRaw) ? statusRaw : "active"
      const halter = halterRaw && isHalter(halterRaw) ? halterRaw : "not_started"
      if (sexRaw && !isSex(sexRaw)) result.warnings.push(`${name}: sex "${sexRaw}" was not recognized, so it was left unknown.`)
      const a2 = blank(row.a2_status)
      const polled = blank(row.polled_status)
      const birthDate = blank(row.birth_date)
      const statusDate = blank(row.status_date)
      if (birthDate && !isIsoDate(birthDate)) {
        result.warnings.push(`${name}: birth date "${birthDate}" was not YYYY-MM-DD, so it was left blank.`)
      }
      if (statusDate && !isIsoDate(statusDate)) {
        result.warnings.push(`${name}: status date "${statusDate}" was not YYYY-MM-DD, so it was left blank.`)
      }
      const fields = {
        name,
        tag: blank(row.tag),
        species,
        sex,
        breed: blank(row.breed),
        registered: boolish(row.registered),
        association: blank(row.association),
        registration_number: blank(row.registration_number),
        birth_date: birthDate && isIsoDate(birthDate) ? birthDate : null,
        birth_height_in: numOrNull(row.birth_height_in),
        birth_weight: blank(row.birth_weight),
        color_notes: blank(row.color_notes),
        status,
        status_date: status === "active" || !statusDate || !isIsoDate(statusDate) ? null : statusDate,
        status_notes: status === "active" ? null : blank(row.status_notes),
        buyer: status === "sold" ? blank(row.buyer) : null,
        sale_price: status === "sold" ? blank(row.sale_price) : null,
        a2_status: a2 as A2Status | null,
        polled_status: polled as PolledStatus | null,
        no_vaccines: boolish(row.no_vaccines) ?? 0,
        sire_name: blank(row.sire),
        dam_name: blank(row.dam),
        current_height_in: numOrNull(row.current_height_in),
        notes: blank(row.notes),
        halter_status: halter,
        halter_age_days: numOrNull(row.halter_age_days),
        updated_at: now,
      }
      if (matches.length === 1) {
        db.prepare(`
          UPDATE animals SET
            name=@name, tag=@tag, sex=@sex, breed=@breed, registered=@registered,
            association=@association, registration_number=@registration_number, birth_date=@birth_date,
            birth_height_in=@birth_height_in, birth_weight=@birth_weight, color_notes=@color_notes,
            status=@status, status_date=@status_date, status_notes=@status_notes,
            buyer=@buyer, sale_price=@sale_price,
            a2_status=@a2_status, polled_status=@polled_status, no_vaccines=@no_vaccines,
            sire_name=@sire_name, dam_name=@dam_name, current_height_in=@current_height_in,
            notes=@notes, halter_status=@halter_status, halter_age_days=@halter_age_days,
            updated_at=@updated_at
          WHERE id=@id
        `).run({ ...fields, id: matches[0].id })
        result.animalsUpdated++
      } else {
        db.prepare(`
          INSERT INTO animals (
            name, tag, species, sex, breed, registered, association, registration_number,
            birth_date, birth_height_in, birth_weight, color_notes,
            status, status_date, status_notes, buyer, sale_price, a2_status, polled_status, no_vaccines,
            sire_name, dam_name, current_height_in, notes, halter_status, halter_age_days,
            created_at, updated_at
          ) VALUES (
            @name, @tag, @species, @sex, @breed, @registered, @association, @registration_number,
            @birth_date, @birth_height_in, @birth_weight, @color_notes,
            @status, @status_date, @status_notes, @buyer, @sale_price, @a2_status, @polled_status, @no_vaccines,
            @sire_name, @dam_name, @current_height_in, @notes, @halter_status, @halter_age_days,
            @created_at, @updated_at
          )
        `).run({ ...fields, created_at: now })
        result.animalsCreated++
      }
    }

    const everyone = listAnimals()
    for (const animal of everyone) {
      const sire = resolveParent(animal.sire_name, animal.species, result.warnings, `${animal.name} sire`)
      const dam = resolveParent(animal.dam_name, animal.species, result.warnings, `${animal.name} dam`)
      const sireId = sire.id === animal.id ? null : sire.id
      const damId = dam.id === animal.id ? null : dam.id
      db.prepare(`
        UPDATE animals
        SET sire_animal_id = ?, sire_name = ?, dam_animal_id = ?, dam_name = ?
        WHERE id = ?
      `).run(sireId, sire.name ?? animal.sire_name, damId, dam.name ?? animal.dam_name, animal.id)
    }
  })
  applyAnimals()

  const applyEvents = db.transaction(() => {
    for (const row of eventRows) {
      const type = row.record_type.trim().toLowerCase()
      const name = blank(row.name)
      const speciesRaw = blank(row.species)?.toLowerCase()
      if (!name || !speciesRaw || !isSpecies(speciesRaw)) {
        result.warnings.push(`Skipped a ${type} row because the animal name and species are required.`)
        continue
      }
      const matches = findAnimalsByName(name, speciesRaw)
      if (matches.length !== 1) {
        result.warnings.push(`Skipped a ${type} for ${name}: ${matches.length === 0 ? "no matching animal" : "more than one match"}.`)
        continue
      }
      const animal = matches[0]
      const created = insertEvent(db, type, animal, row, result)
      if (created) result.eventsCreated++
      else result.eventsSkipped++
    }
  })
  applyEvents()
  return result
}

function insertEvent(
  db: ReturnType<typeof getDb>,
  type: string,
  animal: Animal,
  row: Record<string, string>,
  result: ImportResult,
): boolean {
  if (type === "treatment") {
    const eventName = blank(row.event_name)
    const eventDate = dateOrWarn(blank(row.event_date), `Treatment date for ${animal.name}`, result)
    if (!eventName || !eventDate) {
      if (!eventName || !blank(row.event_date)) result.warnings.push(`Treatment for ${animal.name} needs a name and a date.`)
      return false
    }
    const dose = blank(row.dose)
    const existing = db
      .prepare("SELECT id FROM treatments WHERE animal_id = ? AND name = ? AND given_on = ? AND ifnull(dose, '') = ifnull(?, '')")
      .get(animal.id, eventName, eventDate, dose)
    if (existing) return false
      const withdrawal = dateOrWarn(blank(row.withdrawal_date), `Withdrawal date for ${animal.name}`, result)
    db.prepare(`
      INSERT INTO treatments (animal_id, name, dose, given_on, route, notes, withdrawal_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(animal.id, eventName, dose, eventDate, blank(row.route), blank(row.event_notes), withdrawal)
    return true
  }
  if (type === "vaccine") {
    const eventName = blank(row.event_name)
    const eventDate = dateOrWarn(blank(row.event_date), `Vaccine date for ${animal.name}`, result)
    if (!eventName || !eventDate) {
      if (!eventName || !blank(row.event_date)) result.warnings.push(`Vaccine for ${animal.name} needs a name and a date.`)
      return false
    }
    const existing = db.prepare("SELECT id FROM vaccines WHERE animal_id = ? AND name = ? AND given_on = ?").get(animal.id, eventName, eventDate)
    if (existing) return false
    db.prepare("INSERT INTO vaccines (animal_id, name, given_on, notes) VALUES (?, ?, ?, ?)").run(
      animal.id,
      eventName,
      eventDate,
      blank(row.event_notes),
    )
    return true
  }
  if (type === "heat") {
    const eventDate = dateOrWarn(blank(row.event_date), `Heat date for ${animal.name}`, result)
    if (!eventDate) {
      if (!blank(row.event_date)) result.warnings.push(`Heat for ${animal.name} needs a date.`)
      return false
    }
    const existing = db.prepare("SELECT id FROM heats WHERE animal_id = ? AND observed_on = ?").get(animal.id, eventDate)
    if (existing) return false
    const cycle = numOrNull(row.cycle_days) ?? settingFor(animal.species).cycle_days
    db.prepare("INSERT INTO heats (animal_id, observed_on, cycle_days, notes) VALUES (?, ?, ?, ?)").run(
      animal.id,
      eventDate,
      cycle,
      blank(row.event_notes),
    )
    return true
  }
  if (type === "breeding") {
    const rawDate = blank(row.event_date)
    const eventDate = rawDate ? dateOrWarn(rawDate, `Breeding date for ${animal.name}`, result) : null
    if (rawDate && !eventDate) return false
    const sire = blank(row.sire_of_breeding)
    const notes = blank(row.event_notes)
    const existing = db
      .prepare(`
        SELECT id FROM breedings
        WHERE animal_id = ? AND ifnull(bred_on, '') = ifnull(?, '') AND ifnull(sire_name, '') = ifnull(?, '') AND ifnull(notes, '') = ifnull(?, '')
      `)
      .get(animal.id, eventDate, sire, notes)
    if (existing) return false
    const linked = sire ? resolveParent(sire, animal.species, result.warnings, `${animal.name} breeding sire`) : { id: null, name: null }
    db.prepare(`
      INSERT INTO breedings (animal_id, bred_on, sire_animal_id, sire_name, gestation_days, notes, outcome)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      animal.id,
      eventDate,
      linked.id,
      linked.name ?? sire,
      numOrNull(row.gestation_days),
      notes,
      blank(row.outcome),
    )
    return true
  }
  if (type === "hoof") {
    const eventDate = dateOrWarn(blank(row.event_date), `Hoof trim date for ${animal.name}`, result)
    if (!eventDate) {
      if (!blank(row.event_date)) result.warnings.push(`Hoof trim for ${animal.name} needs a date.`)
      return false
    }
    const existing = db.prepare("SELECT id FROM hoof_trims WHERE animal_id = ? AND trimmed_on = ?").get(animal.id, eventDate)
    if (existing) return false
    const interval = numOrNull(row.interval_days) ?? settingFor(animal.species).hoof_interval_days
    db.prepare("INSERT INTO hoof_trims (animal_id, trimmed_on, interval_days, notes) VALUES (?, ?, ?, ?)").run(
      animal.id,
      eventDate,
      interval,
      blank(row.event_notes),
    )
    return true
  }
  if (type === "note") {
    const note = blank(row.event_notes)
    if (!note) {
      result.warnings.push(`Note for ${animal.name} is empty.`)
      return false
    }
    const year = numOrNull(row.year)
    const existing = db
      .prepare("SELECT id FROM herd_notes WHERE animal_id = ? AND note = ? AND ifnull(year, -1) = ifnull(?, -1)")
      .get(animal.id, note, year)
    if (existing) return false
    db.prepare("INSERT INTO herd_notes (animal_id, year, note, source) VALUES (?, ?, ?, 'csv')").run(animal.id, year, note)
    return true
  }
  result.warnings.push(`Unknown record type "${type}".`)
  return false
}

export type NotebookCommit = ImportResult & { notesAdded: number }

function upsertCattle(db: ReturnType<typeof getDb>, name: string, sexIfNew: "female" | "male" | "unknown", now: string): Animal {
  const matches = findAnimalsByName(name, "cattle")
  if (matches.length === 1) return matches[0]
  if (matches.length > 1) return matches[0]
  const result = db.prepare(`
    INSERT INTO animals (name, species, sex, status, created_at, updated_at)
    VALUES (?, 'cattle', ?, 'active', ?, ?)
  `).run(name, sexIfNew, now, now)
  return findAnimalsByName(name, "cattle").find((animal) => animal.id === Number(result.lastInsertRowid)) as Animal
}

export function importNotebook(text: string, addUnknownSires: boolean): NotebookCommit {
  const parsed = parseNotebook(text)
  const result: NotebookCommit = {
    animalsCreated: 0,
    animalsUpdated: 0,
    eventsCreated: 0,
    eventsSkipped: 0,
    notesAdded: 0,
    warnings: [...parsed.errors],
  }
  const db = getDb()
  const now = nowStamp()
  const before = new Set(listAnimals().map((animal) => animal.id))

  const run = db.transaction(() => {
    for (const row of parsed.rows) {
      for (const warning of row.warnings) result.warnings.push(`Line ${row.line}: ${warning}`)
      if (row.kind === "no-calf") {
        const dam = upsertCattle(db, row.dam, "female", now)
        const note = row.year
          ? `No calf in ${row.year}.`
          : "No calf recorded for a year that was not labeled."
        const existing = db
          .prepare("SELECT id FROM herd_notes WHERE animal_id = ? AND note = ? AND ifnull(year, -1) = ifnull(?, -1)")
          .get(dam.id, note, row.year)
        if (!existing) {
          db.prepare("INSERT INTO herd_notes (animal_id, year, note, source) VALUES (?, ?, ?, 'notebook')").run(dam.id, row.year, note)
          result.notesAdded++
        }
        continue
      }
      applyCalfRow(db, row, addUnknownSires, now, result)
    }
  })
  run()

  const after = listAnimals()
  for (const animal of after) {
    if (!before.has(animal.id)) result.animalsCreated++
  }
  return result
}

function applyCalfRow(
  db: ReturnType<typeof getDb>,
  row: NotebookRow,
  addUnknownSires: boolean,
  now: string,
  result: NotebookCommit,
) {
  if (!row.calf) return
  const dam = upsertCattle(db, row.dam, "female", now)
  let sireId: number | null = null
  let sireName: string | null = row.sire
  if (row.sire) {
    const matches = findAnimalsByName(row.sire, "cattle")
    if (matches.length === 1) {
      sireId = matches[0].id
      sireName = matches[0].name
    } else if (matches.length > 1) {
      result.warnings.push(`Line ${row.line}: more than one ${row.sire}, so the sire was left as text.`)
    } else if (addUnknownSires) {
      const created = upsertCattle(db, row.sire, "male", now)
      sireId = created.id
      sireName = created.name
    }
  }

  const existing = findAnimalsByName(row.calf, "cattle")
  if (existing.length > 1) {
    result.warnings.push(`Line ${row.line}: more than one ${row.calf}, so that calf was skipped.`)
    return
  }
  if (existing.length === 1) {
    const calf = existing[0]
    db.prepare(`
      UPDATE animals SET
        birth_date = COALESCE(birth_date, @birth_date),
        birth_height_in = COALESCE(birth_height_in, @birth_height_in),
        dam_animal_id = COALESCE(dam_animal_id, @dam_id),
        dam_name = COALESCE(dam_name, @dam_name),
        sire_animal_id = COALESCE(sire_animal_id, @sire_id),
        sire_name = COALESCE(sire_name, @sire_name),
        updated_at = @updated_at
      WHERE id = @id
    `).run({
      birth_date: row.birthDate,
      birth_height_in: row.heightIn,
      dam_id: dam.id === calf.id ? null : dam.id,
      dam_name: dam.name,
      sire_id: sireId === calf.id ? null : sireId,
      sire_name: sireName,
      updated_at: now,
      id: calf.id,
    })
    result.animalsUpdated++
    return
  }

  db.prepare(`
    INSERT INTO animals (
      name, species, sex, birth_date, birth_height_in, dam_animal_id, dam_name, sire_animal_id, sire_name,
      created_at, updated_at
    ) VALUES (
      @name, 'cattle', 'unknown', @birth_date, @birth_height_in, @dam_id, @dam_name, @sire_id, @sire_name,
      @created_at, @updated_at
    )
  `).run({
    name: row.calf,
    birth_date: row.birthDate,
    birth_height_in: row.heightIn,
    dam_id: dam.id,
    dam_name: dam.name,
    sire_id: sireId,
    sire_name: sireName,
    created_at: now,
    updated_at: now,
  })
}
