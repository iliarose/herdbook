import { addDays, daysBetween } from "./dates"
import { speciesLabel } from "./species"
import type {
  Animal,
  Breeding,
  Heat,
  HoofTrim,
  Species,
  SpeciesSetting,
  Treatment,
} from "./types"

export type DueKind = "heat" | "due" | "hoof" | "halter" | "withdrawal"

export type DueItem = {
  kind: DueKind
  animalId: number
  animalName: string
  species: Species
  date: string
  title: string
  days: number
}

export type UndatedItem = {
  animalId: number
  animalName: string
  species: Species
  title: string
}

const CLOSED_OUTCOMES = new Set([
  "gave birth",
  "calved",
  "aborted",
  "resorbed",
  "did not settle",
  "open",
  "lost",
])

export function isClosedBreeding(breeding: Breeding): boolean {
  if (breeding.actual_birth_date) return true
  const outcome = breeding.outcome?.trim().toLowerCase()
  return Boolean(outcome && CLOSED_OUTCOMES.has(outcome))
}

export function canCycle(animal: Animal): boolean {
  return animal.sex !== "male"
}

export function buildAgenda(args: {
  animals: Animal[]
  heats: Heat[]
  breedings: Breeding[]
  hooves: HoofTrim[]
  treatments: Treatment[]
  settings: SpeciesSetting[]
  today: string
  halterEnabled?: boolean
}): { overdue: DueItem[]; upcoming: DueItem[]; undated: UndatedItem[]; neverTrimmed: Animal[] } {
  const settings = new Map(args.settings.map((row) => [row.species, row]))
  const overdue: DueItem[] = []
  const upcoming: DueItem[] = []
  const undated: UndatedItem[] = []
  const trimmed = new Set(args.hooves.map((row) => row.animal_id))

  const push = (item: DueItem) => {
    if (item.days < 0) overdue.push(item)
    else upcoming.push(item)
  }

  for (const animal of args.animals) {
    if (animal.status !== "active") continue
    const setting = settings.get(animal.species)
    if (!setting) continue

    if (canCycle(animal)) {
      const heats = args.heats
        .filter((row) => row.animal_id === animal.id)
        .sort((a, b) => b.observed_on.localeCompare(a.observed_on))
      const latest = heats[0]
      if (latest) {
        const date = addDays(latest.observed_on, latest.cycle_days)
        push({
          kind: "heat",
          animalId: animal.id,
          animalName: animal.name,
          species: animal.species,
          date,
          title: `Next heat · ${latest.cycle_days}-day cycle`,
          days: daysBetween(args.today, date),
        })
      }

      for (const breeding of args.breedings.filter((row) => row.animal_id === animal.id)) {
        if (!breeding.bred_on || isClosedBreeding(breeding)) continue
        const days = breeding.gestation_days ?? setting.gestation_days
        const date = addDays(breeding.bred_on, days)
        const sire = breeding.sire_name?.trim()
        push({
          kind: "due",
          animalId: animal.id,
          animalName: animal.name,
          species: animal.species,
          date,
          title: sire ? `Due · bred to ${sire}` : `Due · ${speciesLabel(animal.species)} gestation ${days}d`,
          days: daysBetween(args.today, date),
        })
      }
    }

    const trims = args.hooves
      .filter((row) => row.animal_id === animal.id)
      .sort((a, b) => b.trimmed_on.localeCompare(a.trimmed_on))
    const latestTrim = trims[0]
    if (latestTrim) {
      const date = addDays(latestTrim.trimmed_on, latestTrim.interval_days)
      push({
        kind: "hoof",
        animalId: animal.id,
        animalName: animal.name,
        species: animal.species,
        date,
        title: `Hoof trim · every ${latestTrim.interval_days} days`,
        days: daysBetween(args.today, date),
      })
    }

    if (args.halterEnabled && animal.sex === "female" && animal.halter_status === "not_started") {
      const age = animal.halter_age_days ?? setting.halter_start_age_days
      if (animal.birth_date) {
        const date = addDays(animal.birth_date, age)
        push({
          kind: "halter",
          animalId: animal.id,
          animalName: animal.name,
          species: animal.species,
          date,
          title: `Start halter training · ${age} days old`,
          days: daysBetween(args.today, date),
        })
      } else {
        undated.push({
          animalId: animal.id,
          animalName: animal.name,
          species: animal.species,
          title: "Halter not started, and there is no birth date to count from",
        })
      }
    }

    for (const treatment of args.treatments.filter((row) => row.animal_id === animal.id && row.withdrawal_date)) {
      const date = treatment.withdrawal_date as string
      push({
        kind: "withdrawal",
        animalId: animal.id,
        animalName: animal.name,
        species: animal.species,
        date,
        title: `Withdrawal ends · ${treatment.name}`,
        days: daysBetween(args.today, date),
      })
    }
  }

  const byDate = (a: DueItem, b: DueItem) => a.date.localeCompare(b.date) || a.animalName.localeCompare(b.animalName)
  overdue.sort(byDate)
  upcoming.sort(byDate)

  const neverTrimmed = args.animals
    .filter((animal) => animal.status === "active" && !trimmed.has(animal.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  return { overdue, upcoming, undated, neverTrimmed }
}
