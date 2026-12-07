import type { HalterStatus, PolledStatus, Sex, Species, Status } from "./types"

export const SPECIES_LABEL: Record<Species, string> = {
  cattle: "Cattle",
  sheep: "Sheep",
  goat: "Goats",
  pig: "Pigs",
  horse: "Horses",
}

export const SPECIES_ONE: Record<Species, string> = {
  cattle: "cattle",
  sheep: "sheep",
  goat: "goat",
  pig: "pig",
  horse: "horse",
}

export const PARENT_LABELS: Record<Species, { sire: string; dam: string }> = {
  cattle: { sire: "Sire", dam: "Dam" },
  sheep: { sire: "Ram", dam: "Ewe" },
  goat: { sire: "Billy", dam: "Nanny" },
  horse: { sire: "Stallion", dam: "Mare" },
  pig: { sire: "Boar", dam: "Sow" },
}

/** Starting defaults. Cycle lengths are the ones she asked for. The rest are editable guesses, not from the notebook. */
export const SPECIES_DEFAULTS: Record<
  Species,
  {
    cycle_days: number
    gestation_days: number
    hoof_interval_days: number
    halter_start_age_days: number
  }
> = {
  cattle: { cycle_days: 21, gestation_days: 283, hoof_interval_days: 180, halter_start_age_days: 60 },
  sheep: { cycle_days: 17, gestation_days: 147, hoof_interval_days: 120, halter_start_age_days: 30 },
  goat: { cycle_days: 21, gestation_days: 150, hoof_interval_days: 90, halter_start_age_days: 30 },
  pig: { cycle_days: 21, gestation_days: 114, hoof_interval_days: 180, halter_start_age_days: 21 },
  horse: { cycle_days: 21, gestation_days: 340, hoof_interval_days: 42, halter_start_age_days: 14 },
}

export const SPECIES_TONE: Record<Species, string> = {
  cattle: "bg-[#7ee8b5]/20 text-[#7ee8b5] light:bg-red-900/10 light:text-red-950",
  sheep: "bg-[#7ee8b5]/15 text-[#d8ffe8] light:bg-stone-200 light:text-stone-800",
  goat: "bg-[#7ee8b5]/15 text-[#7ee8b5] light:bg-emerald-900/10 light:text-emerald-950",
  pig: "bg-[#3eb489]/30 text-[#d8ffe8] light:bg-rose-200 light:text-rose-950",
  horse: "bg-[#7ee8b5]/15 text-[#7ee8b5] light:bg-amber-900/15 light:text-amber-950",
}

export function speciesLabel(species: Species) {
  return SPECIES_LABEL[species]
}

export function sexLabel(sex: Sex) {
  if (sex === "female") return "Female"
  if (sex === "male") return "Male"
  return "Sex unknown"
}

export function statusLabel(status: Status) {
  if (status === "active") return "Active"
  if (status === "sold") return "Sold"
  if (status === "butchered") return "Sent to butcher"
  return "Deceased"
}

export function halterLabel(status: HalterStatus) {
  if (status === "not_started") return "Not started"
  if (status === "in_progress") return "In progress"
  return "Done"
}

export function polledLabel(status: PolledStatus) {
  if (status === "PP") return "Homozygous polled (PP)"
  if (status === "Pp") return "Heterozygous polled (Pp)"
  if (status === "pp") return "Horned / non-polled (pp)"
  return "Untested"
}

export function isSpecies(value: string): value is Species {
  return value === "cattle" || value === "sheep" || value === "goat" || value === "pig" || value === "horse"
}

export function isSex(value: string): value is Sex {
  return value === "female" || value === "male" || value === "unknown"
}

export function isStatus(value: string): value is Status {
  return value === "active" || value === "sold" || value === "deceased" || value === "butchered"
}

export function isHalter(value: string): value is HalterStatus {
  return value === "not_started" || value === "in_progress" || value === "done"
}
