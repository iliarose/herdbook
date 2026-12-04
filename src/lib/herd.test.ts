import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { addDays, parseLooseDate } from "./dates"
import { buildAgenda } from "./due"
import { parseNotebook } from "./notebook"
import { canonicalName } from "./seed-data"
import type { Animal, Breeding, Heat, SpeciesSetting } from "./types"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-book-"))
process.env.DATABASE_PATH = path.join(dir, "herd.sqlite")

test("dates and name merges", () => {
  assert.equal(parseLooseDate("Sept 19, 2021"), "2021-09-19")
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
  })
  const heat = agenda.upcoming.find((item) => item.kind === "heat")
  assert.equal(heat?.date, "2026-01-22")
  const due = [...agenda.overdue, ...agenda.upcoming].filter((item) => item.kind === "due")
  assert.equal(due.length, 1)
  assert.equal(due[0].date, addDays("2026-02-01", 283))
  const halter = [...agenda.overdue, ...agenda.upcoming].find((item) => item.kind === "halter")
  assert.equal(halter?.date, "2026-03-02")
})

test("seeded herd matches only the written facts", async () => {
  const { closeDb, getAnimal, listAnimals, listBreedings, listImportLog } = await import("./db")
  const { exportHerdCsv, exportRecordsCsv, importHerdCsv, importNotebook } = await import("./transfer")
  const animals = listAnimals()
  assert.equal(animals.length, 9)
  const names = animals.map((animal) => animal.name).sort()
  assert.deepEqual(names, [
    "Cinnamon Cocoa Puff",
    "Cocoa Puff",
    "Melody",
    "Nessie",
    "Rainy",
    "Rocky",
    "Sugar",
    "Teddy",
    "Tommy",
  ])
  assert.equal(animals.some((animal) => /rocking|jackman|charis/i.test(animal.name)), false)

  const byName = new Map(animals.map((animal) => [animal.name, animal]))
  const teddy = byName.get("Teddy")!
  const sugar = byName.get("Sugar")!
  assert.equal(teddy.birth_date, "2021-09-19")
  assert.equal(teddy.dam_animal_id, sugar.id)
  assert.equal(teddy.dam_name, "Sugar")
  assert.equal(teddy.sex, "unknown")
  assert.equal(teddy.birth_height_in, null)
  assert.equal(teddy.sire_name, null)
  assert.equal(sugar.sex, "female")
  assert.equal(sugar.current_height_in, 43)
  assert.equal(byName.get("Melody")!.current_height_in, 42)
  assert.equal(byName.get("Rainy")!.current_height_in, 50)
  assert.equal(byName.get("Cocoa Puff")!.current_height_in, 44)
  assert.equal(byName.get("Cocoa Puff")!.birth_height_in, null)
  const cinnamon = byName.get("Cinnamon Cocoa Puff")!
  assert.equal(cinnamon.status, "deceased")
  assert.equal(cinnamon.current_height_in, 42)
  assert.equal(cinnamon.status_date, null)
  assert.match(cinnamon.status_notes ?? "", /2022/)
  const nessie = byName.get("Nessie")!
  assert.equal(nessie.status, "deceased")
  assert.equal(nessie.sex, "female")
  const breeding = listBreedings(nessie.id)
  assert.equal(breeding.length, 1)
  assert.equal(breeding[0].sire_name, "charis")
  assert.equal(breeding[0].sire_animal_id, null)
  assert.equal(breeding[0].bred_on, null)
  assert.equal(breeding[0].outcome, "gave birth")

  const log = listImportLog().map((entry) => entry.detail).join("\n")
  assert.match(log, /Cocoa Puff/)
  assert.match(log, /Cinnamon Cocoa Puff/)
  assert.match(log, /Rocking Robins/)
  assert.match(log, /were not on disk/)

  const csv = exportHerdCsv()
  const again = importHerdCsv(csv)
  assert.equal(again.animalsCreated, 0)
  assert.equal(again.animalsUpdated, 9)
  const teddyAfter = getAnimal(teddy.id)!
  assert.equal(teddyAfter.birth_date, "2021-09-19")
  assert.equal(teddyAfter.dam_animal_id, sugar.id)

  const records = exportRecordsCsv()
  const imported = importHerdCsv(records)
  assert.equal(imported.eventsCreated, 0)
  assert.ok(imported.eventsSkipped >= 1)

  const pasted = importNotebook("2022\nMelody, -, , ,\n", false)
  assert.equal(pasted.notesAdded, 1)
  const pastedAgain = importNotebook("2022\nMelody, -, , ,\n", false)
  assert.equal(pastedAgain.notesAdded, 0)
  assert.equal(listAnimals().length, 9)

  closeDb()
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
