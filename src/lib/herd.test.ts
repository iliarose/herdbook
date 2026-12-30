import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { parseCalvingLayout } from "./calving-layout"
import { addDays, parseLooseDate } from "./dates"
import { buildAgenda } from "./due"
import { parseNotebook } from "./notebook"
import { ASSOCIATIONS, BREEDS, associationsFor } from "./breeds"
import { canonicalName } from "./seed-data"
import type { Animal, Breeding, Heat, SpeciesSetting } from "./types"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-book-"))
process.env.DATABASE_PATH = path.join(dir, "herd.sqlite")

test("dates and name merges", () => {
  assert.equal(parseLooseDate("Sept 19, 2021"), "2021-09-19")
  assert.equal(parseLooseDate("sept, 19, 2021"), "2021-09-19")
  assert.equal(parseLooseDate("June 3,2022"), "2022-06-03")
  assert.equal(parseLooseDate("June 30 2022"), "2022-06-30")
  assert.equal(parseLooseDate("May 29,2025"), "2025-05-29")
  assert.equal(parseLooseDate("September 19, 2021"), "2021-09-19")
  assert.equal(parseLooseDate("9/19/21"), "2021-09-19")
  assert.equal(addDays("2021-09-19", 283), "2022-06-29")
  assert.deepEqual(canonicalName("cocoa"), { name: "Cocoa Puff", aliasFrom: "cocoa" })
  assert.deepEqual(canonicalName("coco"), { name: "Cocoa Puff", aliasFrom: "coco" })
  assert.deepEqual(canonicalName("Cinnamon"), { name: "Cinnamon Cocoa Puff", aliasFrom: "Cinnamon" })
  assert.equal(canonicalName("Cocoa Puff").aliasFrom, undefined)
})

test("notebook dash is a note, not a calf", () => {
  const parsed = parseNotebook(`2021
Sugar, Teddy, Jackman, Sept 19, 2021, 31
Melody, -, , ,
cocoa, Button, , 9/2/2020, 28
`)
  assert.equal(parsed.errors.length, 0)
  assert.equal(parsed.rows.length, 3)
  const teddy = parsed.rows[0]
  assert.equal(teddy.kind, "calf")
  assert.equal(teddy.dam, "Sugar")
  assert.equal(teddy.calf, "Teddy")
  assert.equal(teddy.sire, "Jackman")
  assert.equal(teddy.birthDate, "2021-09-19")
  assert.equal(teddy.heightIn, 31)
  assert.equal(parsed.rows[1].kind, "no-calf")
  assert.equal(parsed.rows[1].dam, "Melody")
  assert.equal(parsed.rows[2].dam, "Cocoa Puff")
  assert.equal(parsed.rows[2].birthDate, "2020-09-02")
  assert.ok(parsed.rows[2].warnings.some((warning) => warning.includes("cocoa")))
})

test("next heat and closed breeding", () => {
  const animal = fakeAnimal({ id: 1, sex: "female", birth_date: "2026-01-01" })
  const settings: SpeciesSetting[] = [
    { species: "cattle", cycle_days: 21, gestation_days: 283, hoof_interval_days: 180, halter_start_age_days: 60 },
  ]
  const heats: Heat[] = [{ id: 1, animal_id: 1, observed_on: "2026-01-01", cycle_days: 21, notes: null }]
  const breedings: Breeding[] = [
    {
      id: 1,
      animal_id: 1,
      bred_on: "2026-01-01",
      sire_animal_id: null,
      sire_name: "charis",
      gestation_days: 283,
      notes: null,
      actual_birth_date: null,
      outcome: "gave birth",
    },
    {
      id: 2,
      animal_id: 1,
      bred_on: "2026-02-01",
      sire_animal_id: null,
      sire_name: null,
      gestation_days: 283,
      notes: null,
      actual_birth_date: null,
      outcome: null,
    },
  ]
  const agenda = buildAgenda({
    animals: [animal],
    heats,
    breedings,
    hooves: [],
    treatments: [],
    settings,
    today: "2026-01-10",
    halterEnabled: true,
  })
  const hidden = buildAgenda({
    animals: [{ ...animal, sex: "male" }, { ...animal, id: 2, sex: "unknown" }],
    heats,
    breedings,
    hooves: [],
    treatments: [],
    settings,
    today: "2026-01-10",
    halterEnabled: true,
  })
  assert.equal([...hidden.overdue, ...hidden.upcoming].some((item) => item.kind === "halter"), false)
  assert.equal(hidden.undated.some((item) => item.title.includes("Halter")), false)
  const off = buildAgenda({
    animals: [animal],
    heats,
    breedings,
    hooves: [],
    treatments: [],
    settings,
    today: "2026-01-10",
    halterEnabled: false,
  })
  assert.equal([...off.overdue, ...off.upcoming].some((item) => item.kind === "halter"), false)
  const heat = agenda.upcoming.find((item) => item.kind === "heat")
  assert.equal(heat?.date, "2026-01-22")
  const due = [...agenda.overdue, ...agenda.upcoming].filter((item) => item.kind === "due")
  assert.equal(due.length, 1)
  assert.equal(due[0].date, addDays("2026-02-01", 283))
  const halter = [...agenda.overdue, ...agenda.upcoming].find((item) => item.kind === "halter")
  assert.equal(halter?.date, "2026-03-02")
})

test("breed and registry lists include Mini Jersey", () => {
  assert.ok(BREEDS.cattle.includes("Mini Jersey"))
  assert.ok(BREEDS.cattle.includes("Jersey"))
  assert.ok(BREEDS.sheep.length > 0 && BREEDS.goat.length > 0 && BREEDS.pig.length > 0 && BREEDS.horse.length > 0)
  const mini = associationsFor("cattle", "Mini Jersey")
  assert.match(mini[0], /American Miniature Jersey Association/)
  assert.ok(mini.some((name) => name.includes("Purebred Mini Jersey Society")))
  assert.ok(mini.some((name) => name.includes("Miniature Jersey Herd Book")))
  assert.ok(mini.some((name) => name.includes("IMCBR")))
  assert.ok(ASSOCIATIONS.sheep.length > 0)
})

test("calving layout keeps every named calf and no dash calf", () => {
  const text = fs.readFileSync(path.join(process.cwd(), "data", "cow-records.txt"), "utf8")
  const parsed = parseCalvingLayout(text)
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.calves.length, 14)
  assert.equal(parsed.noCalves.length, 3)
  assert.equal(parsed.heights.length, 5)
  assert.equal(parsed.narratives.length, 1)
  const teddy = parsed.calves.find((row) => row.calf === "Teddy")!
  assert.equal(teddy.dam, "Sugar")
  assert.equal(teddy.sire, "Rocking Robins")
  assert.equal(teddy.birthDate, "2021-09-19")
  assert.equal(teddy.heightIn, null)
  const rainy = parsed.calves.find((row) => row.calf === "Rainy")!
  assert.equal(rainy.dam, "Sugar")
  assert.equal(rainy.sire, "Teddy")
  assert.equal(rainy.birthDate, "2023-06-11")
  assert.equal(rainy.heightIn, 21)
  const ferd = parsed.calves.find((row) => row.calf === "Ferdanind")!
  assert.equal(ferd.dam, "Cocoa Puff")
  assert.equal(ferd.birthDate, "2022-06-03")
  assert.equal(ferd.heightIn, 19)
  const roxy = parsed.calves.find((row) => row.calf === "Roxy")!
  assert.equal(roxy.sire, "Rocky")
  assert.equal(roxy.birthDate, "2025-05-29")
  assert.equal(roxy.heightIn, null)
  assert.ok(parsed.calves.some((row) => row.calf === "Hermonie" && row.dam === "Rainy" && row.heightIn === 21))
  assert.deepEqual(
    parsed.noCalves.map((row) => `${row.dam} ${row.year}`).sort(),
    ["Melody 2023", "Melody 2025", "Sugar 2025"],
  )
  assert.equal(parsed.heights.find((row) => row.name === "Rainy")?.inches, 50)
  assert.equal(parsed.heights.find((row) => row.name === "Cinnamon Cocoa Puff")?.passedYear, 2022)
})

test("seeded herd matches the notebook", async () => {
  const { closeDb, getAnimal, listAnimals, listBreedings, listImportLog, listNotes } = await import("./db")
  const { exportHerdCsv, exportRecordsCsv, importHerdCsv, importNotebook } = await import("./transfer")
  const { setViewer } = await import("./user-context")
  setViewer({ userId: 1, email: "roxnwine@gmail.com", role: "owner", sid: "ab".repeat(32), farmName: "Mini Mint Farm" })
  const animals = await listAnimals()
  assert.equal(animals.length, 18)
  const names = animals.map((animal) => animal.name).sort()
  assert.deepEqual(names, [
    "Cinnamon Cocoa Puff",
    "Cocoa Puff",
    "Ferdanind",
    "Harry",
    "Hercules",
    "Hermonie",
    "Melody",
    "Nessie",
    "Neville",
    "Rainy",
    "Red",
    "Rocky",
    "Romeo",
    "Ron",
    "Roxy",
    "Sugar",
    "Teddy",
    "Tommy",
  ])
  assert.equal(animals.some((animal) => /^(rocking robins|jackman|charis)$/i.test(animal.name)), false)

  const byName = new Map(animals.map((animal) => [animal.name, animal]))
  const sugar = byName.get("Sugar")!
  const teddy = byName.get("Teddy")!
  const rainy = byName.get("Rainy")!
  const tommy = byName.get("Tommy")!
  const rocky = byName.get("Rocky")!
  const nessie = byName.get("Nessie")!
  const melody = byName.get("Melody")!
  const cocoa = byName.get("Cocoa Puff")!
  const cinnamon = byName.get("Cinnamon Cocoa Puff")!

  assert.equal(teddy.sex, "male")
  assert.equal(teddy.birth_date, "2021-09-19")
  assert.equal(teddy.birth_height_in, null)
  assert.equal(teddy.dam_animal_id, sugar.id)
  assert.equal(teddy.sire_animal_id, null)
  assert.equal(teddy.sire_name, "Rocking Robins")

  assert.equal(rainy.sex, "female")
  assert.equal(rainy.birth_date, "2023-06-11")
  assert.equal(rainy.birth_height_in, 21)
  assert.equal(rainy.current_height_in, 50)
  assert.equal(rainy.dam_animal_id, sugar.id)
  assert.equal(rainy.sire_animal_id, teddy.id)

  assert.equal(tommy.sex, "male")
  assert.equal(tommy.birth_date, "2024-06-23")
  assert.equal(tommy.birth_height_in, 22)
  assert.equal(tommy.dam_animal_id, sugar.id)
  assert.equal(tommy.sire_animal_id, teddy.id)

  assert.equal(rocky.sex, "male")
  assert.equal(rocky.birth_date, "2022-06-30")
  assert.equal(rocky.birth_height_in, 22)
  assert.equal(rocky.dam_animal_id, cinnamon.id)
  assert.equal(rocky.sire_name, "Jackman")
  assert.equal(rocky.sire_animal_id, null)

  assert.equal(nessie.sex, "female")
  assert.equal(nessie.status, "deceased")
  assert.equal(nessie.birth_date, "2022-04-16")
  assert.equal(nessie.birth_height_in, 21)
  assert.equal(nessie.dam_animal_id, melody.id)
  assert.equal(nessie.sire_name, "Rocking Robins")
  const breeding = await listBreedings(nessie.id)
  assert.equal(breeding.length, 1)
  assert.equal(breeding[0].sire_name, "Charis")
  assert.equal(breeding[0].sire_animal_id, null)
  assert.equal(breeding[0].bred_on, null)
  assert.equal(breeding[0].outcome, "gave birth")

  assert.equal(cinnamon.status, "deceased")
  assert.equal(cinnamon.current_height_in, 42)
  assert.equal(cinnamon.birth_date, null)
  assert.equal(sugar.current_height_in, 43)
  assert.equal(sugar.birth_date, null)
  assert.equal(melody.current_height_in, 42)
  assert.equal(cocoa.current_height_in, 44)
  assert.equal(byName.get("Ferdanind")!.dam_animal_id, cocoa.id)
  assert.equal(byName.get("Ferdanind")!.sire_name, "Jackman")
  assert.equal(byName.get("Ferdanind")!.sex, "unknown")
  assert.equal(byName.get("Harry")!.sire_animal_id, tommy.id)
  assert.equal(byName.get("Harry")!.birth_height_in, 24)
  assert.equal(byName.get("Hermonie")!.dam_animal_id, rainy.id)
  assert.equal(byName.get("Roxy")!.sire_animal_id, rocky.id)
  assert.equal(byName.get("Roxy")!.birth_height_in, null)
  assert.equal(byName.get("Red")!.sex, "unknown")
  assert.equal(byName.get("Romeo")!.sex, "unknown")

  const melodyNotes = (await listNotes(melody.id)).map((row) => row.note).sort()
  assert.deepEqual(melodyNotes, ["No calf in 2023.", "No calf in 2025."])
  assert.deepEqual((await listNotes(sugar.id)).map((row) => row.note), ["No calf in 2025."])

  const log = (await listImportLog()).map((entry) => entry.detail).join("\n")
  assert.match(log, /18 cattle/)
  assert.match(log, /Ferdanind and Hermonie/)
  assert.match(log, /Charolais/)

  const csv = await exportHerdCsv()
  const again = await importHerdCsv(csv)
  assert.equal(again.animalsCreated, 0)
  assert.equal(again.animalsUpdated, 18)
  assert.equal((await getAnimal(teddy.id))!.sire_name, "Rocking Robins")
  assert.equal((await getAnimal(rainy.id))!.sire_animal_id, teddy.id)

  const records = await exportRecordsCsv()
  const imported = await importHerdCsv(records)
  assert.equal(imported.eventsCreated, 0)
  assert.ok(imported.eventsSkipped >= 1)

  const pasted = await importNotebook("2020\nMelody, -, , ,\n", false)
  assert.equal(pasted.notesAdded, 1)
  const pastedAgain = await importNotebook("2020\nMelody, -, , ,\n", false)
  assert.equal(pastedAgain.notesAdded, 0)
  assert.equal((await listAnimals()).length, 18)

  await closeDb()
})

function fakeAnimal(overrides: Partial<Animal> & Pick<Animal, "id" | "sex" | "birth_date">): Animal {
  return {
    name: "Test cow",
    tag: null,
    species: "cattle",
    breed: null,
    birth_height_in: null,
    birth_weight: null,
    color_notes: null,
    status: "active",
    status_date: null,
    status_notes: null,
    buyer: null,
    sale_price: null,
    death_cause: null,
    death_cause_detail: null,
    butcher_name: null,
    live_weight: null,
    hanging_weight: null,
    meat_lb: null,
    meat_cuts: null,
    processing_cost: null,
    cut_sheet_key: null,
    cut_sheet_name: null,
    user_id: 1,
    registered: null,
    association: null,
    registration_number: null,
    a2_status: null,
    polled_status: null,
    no_vaccines: 0,
    sire_animal_id: null,
    sire_name: null,
    dam_animal_id: null,
    dam_name: null,
    current_height_in: null,
    notes: null,
    halter_status: "not_started",
    halter_age_days: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}
