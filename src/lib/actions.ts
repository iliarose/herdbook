"use server"

import { requireUser } from "./auth"
import { revalidatePath } from "next/cache"
import { isIsoDate } from "./dates"
import {
  getAnimal,
  getDb,
  halterEnabled,
  listAnimals,
  nowStamp,
  settingFor,
} from "./db"
import { CUT_SHEET_MAX_BYTES, normalizeCuts, sumLb } from "./cut-sheet"
import { normalizeBirthDate } from "./herd-sheet"
import { isDeathCause } from "./outcomes"
import { deletePhotoFile, savePhotoFile } from "./photos"
import { isHalter, isSex, isSpecies, isStatus, SPECIES_DEFAULTS } from "./species"
import { importHerdCsv, importNotebook } from "./transfer"
import type { A2Status, Animal, PolledStatus, Species } from "./types"

export type ActionResult = { error: string } | { ok: true; href?: string; message?: string }

function refresh() {
  revalidatePath("/", "layout")
}

function text(form: FormData, key: string): string | null {
  const value = form.get(key)
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function requireDate(form: FormData, key: string, label: string): { value: string | null; error?: string } {
  const value = text(form, key)
  if (!value) return { value: null, error: `${label} needs a date.` }
  if (!isIsoDate(value)) return { value: null, error: `${label} needs a real date.` }
  return { value }
}

function optionalDate(form: FormData, key: string, label: string): { value: string | null; error?: string } {
  const value = text(form, key)
  if (!value) return { value: null }
  if (!isIsoDate(value)) return { value: null, error: `${label} needs a real date.` }
  return { value }
}

function optionalNumber(form: FormData, key: string, label: string): { value: number | null; error?: string } {
  const value = text(form, key)
  if (!value) return { value: null }
  const n = Number(value)
  if (!Number.isFinite(n)) return { value: null, error: `${label} needs a number.` }
  return { value: n }
}

function optionalInt(form: FormData, key: string, label: string): { value: number | null; error?: string } {
  const parsed = optionalNumber(form, key, label)
  if (parsed.error || parsed.value === null) return parsed
  return { value: Math.round(parsed.value) }
}

const A2 = new Set(["A2/A2", "A1/A2", "A1/A1", "untested"])
const POLLED = new Set(["PP", "Pp", "pp", "untested"])

export async function saveAnimal(form: FormData): Promise<ActionResult> {
  await requireUser()
  const idRaw = text(form, "id")
  const id = idRaw ? Number(idRaw) : null
  const name = text(form, "name")
  const speciesRaw = text(form, "species")
  if (!name) return { error: "A name is required." }
  if (!speciesRaw || !isSpecies(speciesRaw)) return { error: "Choose a species." }
  const sexRaw = text(form, "sex") ?? "unknown"
  const statusRaw = text(form, "status") ?? "active"
  if (!isSex(sexRaw)) return { error: "Choose a sex, or leave it unknown." }
  if (!isStatus(statusRaw)) return { error: "Choose a status." }
  const trackHalter = sexRaw === "female" && await halterEnabled()
  const existing = id ? await getAnimal(id) : undefined
  if (id && !existing) return { error: "That animal is no longer in the book." }
  let halterStatus = existing?.halter_status ?? "not_started"
  let halterAgeDays = existing?.halter_age_days ?? null
  if (trackHalter) {
    const halterRaw = text(form, "halter_status") ?? "not_started"
    if (!isHalter(halterRaw)) return { error: "Choose a halter training status." }
    const halterAge = optionalInt(form, "halter_age_days", "Halter age")
    if (halterAge.error) return { error: halterAge.error }
    if (halterAge.value !== null && halterAge.value < 0) return { error: "Halter age cannot be negative." }
    halterStatus = halterRaw
    halterAgeDays = halterAge.value
  }

  const birth = optionalDate(form, "birth_date", "Birth date")
  if (birth.error) return { error: birth.error }
  const statusDate = optionalDate(form, "status_date", "Status date")
  if (statusDate.error) return { error: statusDate.error }
  const height = optionalNumber(form, "birth_height_in", "Birth height")
  if (height.error) return { error: height.error }
  const currentHeight = optionalNumber(form, "current_height_in", "Current height")
  if (currentHeight.error) return { error: currentHeight.error }
  if (height.value !== null && height.value < 0) return { error: "Birth height cannot be negative." }
  if (currentHeight.value !== null && currentHeight.value < 0) return { error: "Current height cannot be negative." }

  const a2 = text(form, "a2_status")
  const polled = text(form, "polled_status")
  if (a2 && !A2.has(a2)) return { error: "A2 status is not one of the listed choices." }
  if (polled && !POLLED.has(polled)) return { error: "Polled status is not one of the listed choices." }

  const sirePick = text(form, "sire_animal_id")
  const damPick = text(form, "dam_animal_id")
  const animals = await listAnimals()
  const sireAnimal = sirePick && sirePick !== "none" ? animals.find((animal) => animal.id === Number(sirePick)) : undefined
  const damAnimal = damPick && damPick !== "none" ? animals.find((animal) => animal.id === Number(damPick)) : undefined
  if (sirePick && sirePick !== "none" && !sireAnimal) return { error: "That sire is no longer in the herd." }
  if (damPick && damPick !== "none" && !damAnimal) return { error: "That dam is no longer in the herd." }
  if (id && (sireAnimal?.id === id || damAnimal?.id === id)) return { error: "An animal cannot be its own parent." }

  const sireName = sireAnimal?.name ?? text(form, "sire_name")
  const damName = damAnimal?.name ?? text(form, "dam_name")
  const now = nowStamp()
  const db = await getDb()
  const fields = {
    name,
    tag: text(form, "tag"),
    species: speciesRaw,
    sex: sexRaw,
    breed: text(form, "breed"),
    registered: text(form, "registered") === "1" ? 1 : text(form, "registered") === "0" ? 0 : null,
    association: text(form, "association"),
    registration_number: text(form, "registration_number"),
    birth_date: birth.value,
    birth_height_in: height.value,
    birth_weight: text(form, "birth_weight"),
    color_notes: text(form, "color_notes"),
    status: statusRaw,
    status_date: statusRaw === "active" ? null : statusDate.value,
    status_notes: statusRaw === "active" ? null : text(form, "status_notes"),
    buyer: statusRaw === "sold" ? text(form, "buyer") : null,
    sale_price: statusRaw === "sold" ? text(form, "sale_price") : null,
    a2_status: (speciesRaw === "cattle" ? a2 : a2) as A2Status | null,
    polled_status: polled as PolledStatus | null,
    no_vaccines: text(form, "no_vaccines") === "1" ? 1 : 0,
    sire_animal_id: sireAnimal?.id ?? null,
    sire_name: sireName,
    dam_animal_id: damAnimal?.id ?? null,
    dam_name: damName,
    current_height_in: currentHeight.value,
    notes: text(form, "notes"),
    halter_status: halterStatus,
    halter_age_days: halterAgeDays,
    updated_at: now,
  }

  let savedId = id
  if (id) {
    await db.prepare(`
      UPDATE animals SET
        name=@name, tag=@tag, species=@species, sex=@sex, breed=@breed,
        registered=@registered, association=@association, registration_number=@registration_number,
        birth_date=@birth_date, birth_height_in=@birth_height_in, birth_weight=@birth_weight,
        color_notes=@color_notes, status=@status, status_date=@status_date, status_notes=@status_notes,
        buyer=@buyer, sale_price=@sale_price,
        a2_status=@a2_status, polled_status=@polled_status, no_vaccines=@no_vaccines,
        sire_animal_id=@sire_animal_id, sire_name=@sire_name, dam_animal_id=@dam_animal_id, dam_name=@dam_name,
        current_height_in=@current_height_in, notes=@notes, halter_status=@halter_status,
        halter_age_days=@halter_age_days, updated_at=@updated_at
      WHERE id=@id AND user_id=@user_id
    `).run({ ...fields, id, user_id: (await requireUser()).userId })
  } else {
    const result = await db.prepare(`
      INSERT INTO animals (
        name, tag, species, sex, breed, registered, association, registration_number,
        birth_date, birth_height_in, birth_weight, color_notes,
        status, status_date, status_notes, buyer, sale_price, a2_status, polled_status, no_vaccines,
        sire_animal_id, sire_name, dam_animal_id, dam_name, current_height_in, notes,
        halter_status, halter_age_days, created_at, updated_at, user_id
      ) VALUES (
        @name, @tag, @species, @sex, @breed, @registered, @association, @registration_number,
        @birth_date, @birth_height_in, @birth_weight, @color_notes,
        @status, @status_date, @status_notes, @buyer, @sale_price, @a2_status, @polled_status, @no_vaccines,
        @sire_animal_id, @sire_name, @dam_animal_id, @dam_name, @current_height_in, @notes,
        @halter_status, @halter_age_days, @created_at, @updated_at, @user_id
      )
    `).run({ ...fields, created_at: now, user_id: (await requireUser()).userId })
    savedId = Number(result.lastInsertRowid)
  }
  refresh()
  return { ok: true, href: `/animals/${savedId}` }
}

export async function markSold(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status === "deceased") return { error: "A deceased animal cannot be marked sold." }
  if (animal.status === "butchered") return { error: "An animal sent to the butcher cannot be marked sold. Undo that first." }
  const sold = requireDate(form, "status_date", "Sale date")
  if (sold.error || !sold.value) return { error: sold.error ?? "A sale date is required." }
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'sold', status_date = ?, buyer = ?, sale_price = ?, status_notes = ?, updated_at = ?
      WHERE id = ?
    `)
    .run(sold.value, text(form, "buyer"), text(form, "sale_price"), text(form, "status_notes"), nowStamp(), id)
  let websiteNote = ""
  try {
    const { syncSoldStatus } = await import("./mmf-sync")
    const problem = await syncSoldStatus(id, "sold")
    if (problem) websiteNote = ` Saved as sold. The website was not updated: ${problem} Retry from this animal’s website section.`
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    websiteNote = ` Saved as sold. The website was not updated: ${message} Retry from this animal’s website section.`
  }
  refresh()
  return { ok: true, message: websiteNote || undefined }
}

export async function undoSale(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status !== "sold") return { error: "This animal is not marked sold." }
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'active', status_date = NULL, buyer = NULL, sale_price = NULL, status_notes = NULL, updated_at = ?
      WHERE id = ?
    `)
    .run(nowStamp(), id)
  let websiteNote = ""
  try {
    const animal = await getAnimal(id)
    const previous = animal ? (await (await getDb()).prepare("SELECT website_status_before_sale AS status FROM animals WHERE id = ?").get(id) as { status: string | null }) : null
    const { syncSoldStatus } = await import("./mmf-sync")
    const problem = await syncSoldStatus(id, previous?.status || "herd")
    if (problem) websiteNote = ` Returned to the herd. The website was not updated: ${problem} Retry from this animal’s website section.`
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    websiteNote = ` Returned to the herd. The website was not updated: ${message} Retry from this animal’s website section.`
  }
  refresh()
  return { ok: true, message: websiteNote || undefined }
}

export async function markDeceased(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status === "butchered") return { error: "Undo the butcher record before recording a death." }
  const died = requireDate(form, "status_date", "Date of death")
  if (died.error || !died.value) return { error: died.error ?? "A date of death is required." }
  const cause = text(form, "death_cause") || "unknown"
  if (!isDeathCause(cause)) return { error: "Choose a cause from the list." }
  const detail = cause === "other" ? text(form, "death_cause_detail") : null
  if (cause === "other" && !detail) return { error: "Type the cause when you choose Other." }
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'deceased', status_date = ?, death_cause = ?, death_cause_detail = ?, status_notes = ?, updated_at = ?
      WHERE id = ?
    `)
    .run(died.value, cause, detail, text(form, "status_notes"), nowStamp(), id)
  refresh()
  return { ok: true }
}

export async function undoDeath(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status !== "deceased") return { error: "This animal is not marked deceased." }
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'active', status_date = NULL, death_cause = NULL, death_cause_detail = NULL, status_notes = NULL, updated_at = ?
      WHERE id = ?
    `)
    .run(nowStamp(), id)
  refresh()
  return { ok: true }
}

function cutsFromForm(form: FormData): { rows: ReturnType<typeof normalizeCuts>; error?: string } {
  const raw = text(form, "cuts_json")
  if (!raw) return { rows: null }
  try {
    const rows = normalizeCuts(JSON.parse(raw))
    if (!rows) return { rows: null, error: "The cut sheet rows could not be read. Try the upload again." }
    return { rows }
  } catch {
    return { rows: null, error: "The cut sheet rows could not be read. Try the upload again." }
  }
}

async function takeCutSheet(form: FormData, animal: Animal): Promise<{ key: string; name: string } | { error: string } | null> {
  const file = form.get("cut_sheet")
  if (!(file instanceof File) || file.size === 0) return null
  const name = file.name || "cut-sheet.csv"
  if (!/\.(xlsx|xls|csv)$/i.test(name)) return { error: "Upload an .xlsx, .xls, or .csv cut sheet." }
  if (file.size > CUT_SHEET_MAX_BYTES) return { error: "Cut sheets must be 5 MB or smaller." }
  const key = await savePhotoFile((await requireUser()).userId, "cut-sheet", animal.id, name, new Uint8Array(await file.arrayBuffer()))
  return { key, name }
}

async function writeCuts(animalId: number, rows: NonNullable<ReturnType<typeof normalizeCuts>>) {
  const db = await getDb()
  await db.prepare("DELETE FROM butcher_cuts WHERE animal_id = ?").run(animalId)
  const userId = (await requireUser()).userId
  const insert = db.prepare("INSERT INTO butcher_cuts (animal_id, cut, lb, packages, price, notes, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
  for (const row of rows) await insert.run(animalId, row.cut, row.lb, row.packages, row.price, row.notes, userId)
}

async function dropCutSheet(animal: Animal) {
  await (await getDb()).prepare("DELETE FROM butcher_cuts WHERE animal_id = ?").run(animal.id)
  if (animal.cut_sheet_key) {
    try {
      await deletePhotoFile((await requireUser()).userId, "cut-sheet", animal.id, animal.cut_sheet_key)
    } catch {
      // The file may already be gone.
    }
  }
  await (await getDb()).prepare("UPDATE animals SET cut_sheet_key = NULL, cut_sheet_name = NULL WHERE id = ?").run(animal.id)
}

export async function markButchered(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status === "deceased") return { error: "A deceased animal cannot be sent to the butcher." }
  const sent = requireDate(form, "status_date", "Date sent")
  if (sent.error || !sent.value) return { error: sent.error ?? "The date sent is required." }
  const meat = text(form, "meat_lb")
  let meatLb = meat ? Number(meat) : null
  if (meat && !Number.isFinite(meatLb)) return { error: "Packaged meat needs a number of pounds." }
  const cuts = cutsFromForm(form)
  if (cuts.error) return { error: cuts.error }
  if (meatLb === null && cuts.rows?.length) meatLb = sumLb(cuts.rows) || null
  const sheet = await takeCutSheet(form, animal)
  if (sheet && "error" in sheet) return { error: sheet.error }
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'butchered', status_date = ?, butcher_name = ?, live_weight = ?, hanging_weight = ?,
          meat_lb = ?, meat_cuts = ?, processing_cost = ?, status_notes = ?, updated_at = ?
      WHERE id = ?
    `)
    .run(
      sent.value,
      text(form, "butcher_name"),
      text(form, "live_weight"),
      text(form, "hanging_weight"),
      meatLb,
      text(form, "meat_cuts"),
      text(form, "processing_cost"),
      text(form, "status_notes"),
      nowStamp(),
      id,
    )
  if (cuts.rows) await writeCuts(id, cuts.rows)
  if (sheet) {
    if (animal.cut_sheet_key && animal.cut_sheet_key !== sheet.key) {
      try {
        await deletePhotoFile((await requireUser()).userId, "cut-sheet", id, animal.cut_sheet_key)
      } catch {
        // The previous file may already be gone.
      }
    }
    await (await getDb()).prepare("UPDATE animals SET cut_sheet_key = ?, cut_sheet_name = ? WHERE id = ?").run(sheet.key, sheet.name, id)
  }
  let websiteNote = ""
  try {
    const { syncSoldStatus } = await import("./mmf-sync")
    const problem = await syncSoldStatus(id, "sold")
    if (problem) websiteNote = ` Saved as sent to the butcher. The website was not updated: ${problem} Retry from this animal’s website section.`
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    websiteNote = ` Saved as sent to the butcher. The website was not updated: ${message} Retry from this animal’s website section.`
  }
  refresh()
  return { ok: true, message: websiteNote || undefined }
}

export async function undoButcher(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status !== "butchered") return { error: "This animal is not marked sent to the butcher." }
  await dropCutSheet(animal)
  await (await getDb())
    .prepare(`
      UPDATE animals
      SET status = 'active', status_date = NULL, butcher_name = NULL, live_weight = NULL, hanging_weight = NULL,
          meat_lb = NULL, meat_cuts = NULL, processing_cost = NULL, status_notes = NULL, updated_at = ?
      WHERE id = ?
    `)
    .run(nowStamp(), id)
  let websiteNote = ""
  try {
    const previous = await (await getDb()).prepare("SELECT website_status_before_sale AS status FROM animals WHERE id = ?").get(id) as { status: string | null }
    const { syncSoldStatus } = await import("./mmf-sync")
    const problem = await syncSoldStatus(id, previous?.status || "herd")
    if (problem) websiteNote = ` Returned to the herd. The website was not updated: ${problem} Retry from this animal’s website section.`
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    websiteNote = ` Returned to the herd. The website was not updated: ${message} Retry from this animal’s website section.`
  }
  refresh()
  return { ok: true, message: websiteNote || undefined }
}

export async function saveCutSheet(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is no longer in the book." }
  if (animal.status !== "butchered") return { error: "Save a butcher record before uploading a cut sheet." }
  const cuts = cutsFromForm(form)
  if (cuts.error) return { error: cuts.error }
  const sheet = await takeCutSheet(form, animal)
  if (sheet && "error" in sheet) return { error: sheet.error }
  if (!cuts.rows && !sheet) return { error: "Choose a cut sheet to upload." }
  const meat = text(form, "meat_lb")
  let meatLb = meat ? Number(meat) : animal.meat_lb
  if (meat && !Number.isFinite(meatLb)) return { error: "Packaged meat needs a number of pounds." }
  if (!meat && cuts.rows?.length) meatLb = sumLb(cuts.rows) || meatLb
  if (cuts.rows) await writeCuts(id, cuts.rows)
  if (sheet) {
    if (animal.cut_sheet_key && animal.cut_sheet_key !== sheet.key) {
      try {
        await deletePhotoFile((await requireUser()).userId, "cut-sheet", id, animal.cut_sheet_key)
      } catch {
        // The previous file may already be gone.
      }
    }
    await (await getDb()).prepare("UPDATE animals SET cut_sheet_key = ?, cut_sheet_name = ?, meat_lb = ?, updated_at = ? WHERE id = ?").run(sheet.key, sheet.name, meatLb, nowStamp(), id)
  } else {
    await (await getDb()).prepare("UPDATE animals SET meat_lb = ?, updated_at = ? WHERE id = ?").run(meatLb, nowStamp(), id)
  }
  refresh()
  return { ok: true }
}

export async function deleteAnimal(form: FormData): Promise<ActionResult> {
  await requireUser()
  const id = Number(text(form, "id"))
  const animal = await getAnimal(id)
  if (!animal) return { error: "That animal is already gone." }
  if (animal.cut_sheet_key) {
    try {
      await deletePhotoFile((await requireUser()).userId, "cut-sheet", id, animal.cut_sheet_key)
    } catch {
      // The file may already be gone.
    }
  }
  const db = await getDb()
  const run = db.transaction(async () => {
    await db.prepare("UPDATE animals SET dam_name = COALESCE(dam_name, ?), dam_animal_id = NULL WHERE dam_animal_id = ?").run(animal.name, id)
    await db.prepare("UPDATE animals SET sire_name = COALESCE(sire_name, ?), sire_animal_id = NULL WHERE sire_animal_id = ?").run(animal.name, id)
    await db.prepare("UPDATE breedings SET sire_name = COALESCE(sire_name, ?), sire_animal_id = NULL WHERE sire_animal_id = ?").run(animal.name, id)
    await db.prepare("DELETE FROM animals WHERE id = ?").run(id)
  })
  await run()
  refresh()
  return { ok: true, href: "/animals" }
}

async function animalOrError(form: FormData): Promise<{ id: number } | { error: string }> {
  const id = Number(text(form, "animal_id"))
  if (!await getAnimal(id)) return { error: "That animal is no longer in the book." }
  return { id }
}

export async function saveTreatment(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  const name = text(form, "name")
  const given = requireDate(form, "given_on", "Medicine")
  if (!name) return { error: "Name the medicine or supplement." }
  if (given.error || !given.value) return { error: given.error ?? "A date is required." }
  const withdrawal = optionalDate(form, "withdrawal_date", "Withdrawal")
  if (withdrawal.error) return { error: withdrawal.error }
  const id = text(form, "record_id")
  const fields = [name, text(form, "dose"), given.value, text(form, "route"), text(form, "notes"), withdrawal.value, animal.id]
  const db = await getDb()
  if (id) {
    await db.prepare(`
      UPDATE treatments
      SET name=?, dose=?, given_on=?, route=?, notes=?, withdrawal_date=?
      WHERE id=? AND animal_id=?
    `).run(...fields.slice(0, 6), Number(id), animal.id)
  } else {
    await db.prepare(`
      INSERT INTO treatments (name, dose, given_on, route, notes, withdrawal_date, animal_id, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(...fields, (await requireUser()).userId)
  }
  refresh()
  return { ok: true }
}

export async function deleteTreatment(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM treatments WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveVaccine(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  const name = text(form, "name")
  const given = requireDate(form, "given_on", "Vaccine")
  if (!name) return { error: "Name the vaccine." }
  if (given.error || !given.value) return { error: given.error ?? "A date is required." }
  const id = text(form, "record_id")
  const db = await getDb()
  if (id) {
    await db.prepare("UPDATE vaccines SET name=?, given_on=?, notes=? WHERE id=? AND animal_id=?").run(
      name,
      given.value,
      text(form, "notes"),
      Number(id),
      animal.id,
    )
  } else {
    await db.prepare("INSERT INTO vaccines (name, given_on, notes, animal_id, user_id) VALUES (?, ?, ?, ?, ?)").run(
      name,
      given.value,
      text(form, "notes"),
      animal.id,
      (await requireUser()).userId,
    )
  }
  refresh()
  return { ok: true }
}

export async function deleteVaccine(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM vaccines WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveHeat(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animalRow = await animalOrError(form)
  if ("error" in animalRow) return animalRow
  const animal = (await getAnimal(animalRow.id))!
  const observed = requireDate(form, "observed_on", "Heat")
  if (observed.error || !observed.value) return { error: observed.error ?? "A date is required." }
  const cycle = optionalInt(form, "cycle_days", "Cycle length")
  if (cycle.error) return { error: cycle.error }
  const days = cycle.value ?? (await settingFor(animal.species)).cycle_days
  if (days <= 0) return { error: "Cycle length has to be at least 1 day." }
  const id = text(form, "record_id")
  const db = await getDb()
  if (id) {
    await db.prepare("UPDATE heats SET observed_on=?, cycle_days=?, notes=? WHERE id=? AND animal_id=?").run(
      observed.value,
      days,
      text(form, "notes"),
      Number(id),
      animal.id,
    )
  } else {
    await db.prepare("INSERT INTO heats (observed_on, cycle_days, notes, animal_id, user_id) VALUES (?, ?, ?, ?, ?)").run(
      observed.value,
      days,
      text(form, "notes"),
      animal.id,
      (await requireUser()).userId,
    )
  }
  refresh()
  return { ok: true }
}

export async function deleteHeat(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM heats WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveBreeding(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animalRow = await animalOrError(form)
  if ("error" in animalRow) return animalRow
  const animal = (await getAnimal(animalRow.id))!
  const bred = optionalDate(form, "bred_on", "Breeding date")
  if (bred.error) return { error: bred.error }
  const actual = optionalDate(form, "actual_birth_date", "Birth date")
  if (actual.error) return { error: actual.error }
  const gestation = optionalInt(form, "gestation_days", "Gestation")
  if (gestation.error) return { error: gestation.error }
  if (gestation.value !== null && gestation.value <= 0) return { error: "Gestation has to be at least 1 day." }
  const sirePick = text(form, "sire_animal_id")
  const sireAnimal = sirePick && sirePick !== "none" ? (await listAnimals()).find((item) => item.id === Number(sirePick)) : undefined
  if (sirePick && sirePick !== "none" && !sireAnimal) return { error: "That sire is no longer in the herd." }
  const days = gestation.value ?? (bred.value ? (await settingFor(animal.species)).gestation_days : null)
  const id = text(form, "record_id")
  const fields = {
    bred_on: bred.value,
    sire_animal_id: sireAnimal?.id ?? null,
    sire_name: sireAnimal?.name ?? text(form, "sire_name"),
    gestation_days: days,
    notes: text(form, "notes"),
    actual_birth_date: actual.value,
    outcome: text(form, "outcome"),
    animal_id: animal.id,
  }
  const db = await getDb()
  if (id) {
    await db.prepare(`
      UPDATE breedings SET
        bred_on=@bred_on, sire_animal_id=@sire_animal_id, sire_name=@sire_name,
        gestation_days=@gestation_days, notes=@notes, actual_birth_date=@actual_birth_date, outcome=@outcome
      WHERE id=@id AND animal_id=@animal_id
    `).run({ ...fields, id: Number(id) })
  } else {
    await db.prepare(`
      INSERT INTO breedings (
        bred_on, sire_animal_id, sire_name, gestation_days, notes, actual_birth_date, outcome, animal_id, user_id
      ) VALUES (
        @bred_on, @sire_animal_id, @sire_name, @gestation_days, @notes, @actual_birth_date, @outcome, @animal_id, @user_id
      )
    `).run({ ...fields, user_id: (await requireUser()).userId })
  }
  refresh()
  return { ok: true }
}

export async function deleteBreeding(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM breedings WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveHoof(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animalRow = await animalOrError(form)
  if ("error" in animalRow) return animalRow
  const animal = (await getAnimal(animalRow.id))!
  const trimmed = requireDate(form, "trimmed_on", "Hoof trim")
  if (trimmed.error || !trimmed.value) return { error: trimmed.error ?? "A date is required." }
  const interval = optionalInt(form, "interval_days", "Interval")
  if (interval.error) return { error: interval.error }
  const days = interval.value ?? (await settingFor(animal.species)).hoof_interval_days
  if (days <= 0) return { error: "The interval has to be at least 1 day." }
  const id = text(form, "record_id")
  const db = await getDb()
  if (id) {
    await db.prepare("UPDATE hoof_trims SET trimmed_on=?, interval_days=?, notes=? WHERE id=? AND animal_id=?").run(
      trimmed.value,
      days,
      text(form, "notes"),
      Number(id),
      animal.id,
    )
  } else {
    await db.prepare("INSERT INTO hoof_trims (trimmed_on, interval_days, notes, animal_id, user_id) VALUES (?, ?, ?, ?, ?)").run(
      trimmed.value,
      days,
      text(form, "notes"),
      animal.id,
      (await requireUser()).userId,
    )
  }
  refresh()
  return { ok: true }
}

export async function deleteHoof(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM hoof_trims WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveNote(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  const note = text(form, "note")
  if (!note) return { error: "Write the note before saving it." }
  const year = optionalInt(form, "year", "Year")
  if (year.error) return { error: year.error }
  const id = text(form, "record_id")
  const db = await getDb()
  if (id) {
    await db.prepare("UPDATE herd_notes SET note=?, year=?, source='edited' WHERE id=? AND animal_id=?").run(
      note,
      year.value,
      Number(id),
      animal.id,
    )
  } else {
    await db.prepare("INSERT INTO herd_notes (note, year, source, animal_id, user_id) VALUES (?, ?, 'manual', ?, ?)").run(note, year.value, animal.id, (await requireUser()).userId)
  }
  refresh()
  return { ok: true }
}

export async function deleteNote(form: FormData): Promise<ActionResult> {
  await requireUser()
  const animal = await animalOrError(form)
  if ("error" in animal) return animal
  await (await getDb()).prepare("DELETE FROM herd_notes WHERE id = ? AND animal_id = ?").run(Number(text(form, "record_id")), animal.id)
  refresh()
  return { ok: true }
}

export async function saveSettings(form: FormData): Promise<ActionResult> {
  await requireUser()
  const db = await getDb()
  const speciesList = Object.keys(SPECIES_DEFAULTS) as Species[]
  for (const species of speciesList) {
    const cycle = Number(text(form, `${species}_cycle_days`))
    const gestation = Number(text(form, `${species}_gestation_days`))
    const hoof = Number(text(form, `${species}_hoof_interval_days`))
    const halterText = text(form, `${species}_halter_start_age_days`)
    if (![cycle, gestation, hoof].every((n) => Number.isFinite(n) && n > 0)) {
      return { error: `Every ${species} number has to be at least 1 day.` }
    }
    if (halterText) {
      const halter = Number(halterText)
      if (!Number.isFinite(halter) || halter <= 0) {
        return { error: `Every ${species} number has to be at least 1 day.` }
      }
      await db.prepare(`
        UPDATE species_settings
        SET cycle_days=?, gestation_days=?, hoof_interval_days=?, halter_start_age_days=?
        WHERE user_id=? AND species=?
      `).run(Math.round(cycle), Math.round(gestation), Math.round(hoof), Math.round(halter), (await requireUser()).userId, species)
    } else {
      await db.prepare(`
        UPDATE species_settings
        SET cycle_days=?, gestation_days=?, hoof_interval_days=?
        WHERE user_id=? AND species=?
      `).run(Math.round(cycle), Math.round(gestation), Math.round(hoof), (await requireUser()).userId, species)
    }
  }
  await db.prepare(`
    INSERT INTO user_settings (user_id, key, value) VALUES (?, 'halter_enabled', ?)
    ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value
  `).run((await requireUser()).userId, text(form, "halter_enabled") === "1" ? "1" : "0")
  refresh()
  return { ok: true, message: "Defaults saved. New logs use these numbers. Dates already saved on a heat, breeding, or trim stay as they were." }
}

export async function importSpreadsheet(rows: { name: string; species: string; sex: string; breed: string; tag: string; birthDate: string; status: string; sire: string; dam: string; registered: string; notes: string }[]): Promise<ActionResult> {
  const session = await requireUser()
  if (!Array.isArray(rows) || rows.length === 0) return { error: "Add at least one animal row." }
  if (rows.length > 500) return { error: "Import 500 animals or fewer at a time." }
  const db = await getDb()
  const now = nowStamp()
  let added = 0
  for (const row of rows) {
    const name = row.name?.trim()
    if (!name) continue
    const species = row.species?.trim().toLowerCase()
    const sex = row.sex?.trim().toLowerCase() || "unknown"
    const status = row.status?.trim().toLowerCase() || "active"
    if (!isSpecies(species)) return { error: `${name} needs a species: cattle, sheep, goat, pig, or horse.` }
    if (!isSex(sex)) return { error: `${name} needs a sex of female, male, or unknown.` }
    if (!isStatus(status)) return { error: `${name} needs a status of active, sold, butchered, or deceased.` }
    const birthRaw = row.birthDate?.trim() || ""
    const birth = birthRaw ? normalizeBirthDate(birthRaw) : null
    if (birth && !isIsoDate(birth)) return { error: `${name} needs a birth date like 2024-04-02.` }
    const registeredText = row.registered?.trim().toLowerCase()
    const registered = registeredText === "yes" || registeredText === "1" || registeredText === "true" ? 1 : registeredText === "no" || registeredText === "0" || registeredText === "false" ? 0 : null
    await db.prepare(`
      INSERT INTO animals (name, species, sex, breed, tag, birth_date, status, sire_name, dam_name, registered, notes, created_at, updated_at, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, species, sex, row.breed?.trim() || null, row.tag?.trim() || null, birth, status, row.sire?.trim() || null, row.dam?.trim() || null, registered, row.notes?.trim() || null, now, now, session.userId)
    added += 1
  }
  const herd = await listAnimals()
  for (const animal of herd) {
    const sire = animal.sire_name ? herd.find((item) => item.id !== animal.id && item.name.toLowerCase() === animal.sire_name!.toLowerCase()) : undefined
    const dam = animal.dam_name ? herd.find((item) => item.id !== animal.id && item.name.toLowerCase() === animal.dam_name!.toLowerCase()) : undefined
    if (!animal.sire_animal_id && sire) await db.prepare("UPDATE animals SET sire_animal_id = ? WHERE id = ? AND user_id = ?").run(sire.id, animal.id, session.userId)
    if (!animal.dam_animal_id && dam) await db.prepare("UPDATE animals SET dam_animal_id = ? WHERE id = ? AND user_id = ?").run(dam.id, animal.id, session.userId)
  }
  refresh()
  return { ok: true, message: `${added} animals added to your book.` }
}

export async function importCsvAction(form: FormData): Promise<ActionResult> {
  await requireUser()
  const file = form.get("file")
  const pasted = text(form, "csv")
  let body = pasted ?? ""
  if (file instanceof File && file.size > 0) body = await file.text()
  if (!body.trim()) return { error: "Choose a CSV file or paste the rows." }
  const result = await importHerdCsv(body)
  refresh()
  const summary = [
    `${result.animalsCreated} animals added`,
    `${result.animalsUpdated} updated`,
    `${result.eventsCreated} records added`,
    `${result.eventsSkipped} duplicates skipped`,
  ].join(", ")
  return {
    ok: true,
    message: result.warnings.length ? `${summary}. ${result.warnings.join(" ")}` : `${summary}.`,
  }
}

export async function importNotebookAction(form: FormData): Promise<ActionResult> {
  const session = await requireUser()
  if (session.role !== "owner") return { error: "The notebook import belongs to the Mini Mint Farm book." }
  const body = text(form, "notebook")
  if (!body) return { error: "Paste the calving rows first." }
  const result = await importNotebook(body, text(form, "add_sires") === "1")
  refresh()
  const summary = `${result.animalsCreated} animals added, ${result.animalsUpdated} calves updated, ${result.notesAdded} no-calf notes added.`
  return {
    ok: true,
    message: result.warnings.length ? `${summary} ${result.warnings.join(" ")}` : summary,
  }
}
