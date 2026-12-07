import type { Species } from "./types"

export const DEATH_CAUSES = [
  "old_age",
  "illness",
  "bloat",
  "birthing",
  "injury",
  "predator",
  "poisoning",
  "pneumonia",
  "scours",
  "parasites",
  "milk_fever",
  "hardware",
  "weather",
  "euthanized",
  "stillborn",
  "unknown",
  "other",
] as const

export type DeathCause = (typeof DEATH_CAUSES)[number]

const ALL: DeathCause[] = [...DEATH_CAUSES]

const BY_SPECIES: Record<Species, DeathCause[]> = {
  cattle: ALL,
  sheep: ALL.filter((cause) => cause !== "hardware"),
  goat: ALL.filter((cause) => cause !== "hardware"),
  pig: ALL.filter((cause) => cause !== "bloat" && cause !== "milk_fever" && cause !== "hardware"),
  horse: ALL.filter((cause) => cause !== "bloat" && cause !== "scours" && cause !== "milk_fever" && cause !== "hardware"),
}

const BIRTHING: Record<Species, string> = {
  cattle: "Calving complications",
  sheep: "Lambing complications",
  goat: "Kidding complications",
  pig: "Farrowing complications",
  horse: "Foaling complications",
}

export function deathCausesFor(species: Species): DeathCause[] {
  return BY_SPECIES[species]
}

export function deathCauseLabel(cause: string | null | undefined, species: Species): string {
  if (!cause) return "Unknown"
  if (cause === "old_age") return "Old age"
  if (cause === "illness") return "Illness/disease"
  if (cause === "bloat") return "Bloat"
  if (cause === "birthing") return BIRTHING[species]
  if (cause === "injury") return "Injury/accident"
  if (cause === "predator") return "Predator"
  if (cause === "poisoning") return "Poisoning/toxic plant"
  if (cause === "pneumonia") return "Pneumonia/respiratory"
  if (cause === "scours") return "Scours"
  if (cause === "parasites") return "Parasites"
  if (cause === "milk_fever") return "Milk fever/metabolic"
  if (cause === "hardware") return "Hardware disease"
  if (cause === "weather") return "Weather/exposure"
  if (cause === "euthanized") return "Euthanized"
  if (cause === "stillborn") return "Stillborn"
  if (cause === "unknown") return "Unknown"
  if (cause === "other") return "Other"
  return "Unknown"
}

export function isDeathCause(value: string): value is DeathCause {
  return (DEATH_CAUSES as readonly string[]).includes(value)
}

export function meatWord(species: Species): string {
  if (species === "cattle") return "beef"
  if (species === "pig") return "pork"
  if (species === "sheep") return "lamb/mutton"
  if (species === "goat") return "chevon/goat"
  return "horse meat"
}

export function meatWordTitle(species: Species): string {
  const word = meatWord(species)
  return word.charAt(0).toUpperCase() + word.slice(1)
}
