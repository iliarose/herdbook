import type { Sex, Species, Status } from "./types"

/**
 * Names that the request treats as the same cow.
 * Keys are lowercase. The value is the name stored in the book.
 */
export const NAME_ALIASES: Record<string, string> = {
  cocoa: "Cocoa Puff",
  coco: "Cocoa Puff",
  "cocoa puff": "Cocoa Puff",
  cinnamon: "Cinnamon Cocoa Puff",
  "cinnamon cocoa puff": "Cinnamon Cocoa Puff",
}

export function canonicalName(raw: string): { name: string; aliasFrom?: string } {
  const trimmed = raw.trim().replace(/\s+/g, " ")
  const key = trimmed.toLowerCase()
  const mapped = NAME_ALIASES[key]
  if (!mapped) return { name: trimmed }
  if (mapped.toLowerCase() === key) return { name: mapped }
  return { name: mapped, aliasFrom: trimmed }
}

export type SeedAnimal = {
  name: string
  species: Species
  sex: Sex
  status: Status
  statusNotes?: string
  birthDate?: string
  currentHeight?: number
  damName?: string
  notes?: string
}

/**
 * Only facts stated in the request. Yearly calving rows were not available as a file,
 * so they are not filled in here.
 */
export const SEED_ANIMALS: SeedAnimal[] = [
  {
    name: "Melody",
    species: "cattle",
    sex: "female",
    status: "active",
    currentHeight: 42,
  },
  {
    name: "Rainy",
    species: "cattle",
    sex: "female",
    status: "active",
    currentHeight: 50,
    notes:
      "Named as a calf who later became a parent. Dam, sire, birth date, and birth height were not in the text available here.",
  },
  {
    name: "Sugar",
    species: "cattle",
    sex: "female",
    status: "active",
    currentHeight: 43,
  },
  {
    name: "Cocoa Puff",
    species: "cattle",
    sex: "female",
    status: "active",
    currentHeight: 44,
    notes: "Also written as cocoa and coco. Treated as one cow.",
  },
  {
    name: "Cinnamon Cocoa Puff",
    species: "cattle",
    sex: "female",
    status: "deceased",
    statusNotes: "Passed in 2022 (written as 'passed in 22'). No month or day.",
    currentHeight: 42,
    notes: "Also written as cinnamon. Treated as the same cow.",
  },
  {
    name: "Teddy",
    species: "cattle",
    sex: "unknown",
    status: "active",
    birthDate: "2021-09-19",
    damName: "Sugar",
    notes:
      "2021 row: dam Sugar, calf Teddy, birth date September 19, 2021. Birth height and sire were not in the text available here. Later became a parent; those offspring are not named in that text.",
  },
  {
    name: "Tommy",
    species: "cattle",
    sex: "unknown",
    status: "active",
    notes:
      "Named as a calf who later became a parent. Dam, sire, birth date, birth height, and sex were not in the text available here.",
  },
  {
    name: "Rocky",
    species: "cattle",
    sex: "unknown",
    status: "active",
    notes:
      "Named as a calf who later became a parent. Dam, sire, birth date, birth height, and sex were not in the text available here.",
  },
  {
    name: "Nessie",
    species: "cattle",
    sex: "female",
    status: "deceased",
    statusNotes: "Put down in 2023, shortly after giving birth. No month or day.",
    notes:
      "Bred through the fence to a Charolais recorded as charis. The calf's name, birth date, and birth height were not in the text available here, so the calf is not in the book.",
  },
]

export const SEED_LOG: { kind: "source" | "merge" | "interpretation" | "unclear"; detail: string }[] = [
  {
    kind: "source",
    detail:
      "The calving notebook files named in the request (cow-records.pdf and the pdftotext file cow-records.txt) were not on disk at /agent/uploads/cow-records_39da.pdf or /agent/uploads/cow-records_a78a.txt. Yearly rows were not copied, and no dam, calf, sire, date, or height was guessed to fill that gap. Nine animals were created from names in the request itself: Melody, Rainy, Sugar, Cocoa Puff, Cinnamon Cocoa Puff, Teddy, Tommy, Rocky, and Nessie.",
  },
  {
    kind: "merge",
    detail:
      "Cocoa, Cocoa Puff, and Coco are one cow, stored as Cocoa Puff. That is the hypothesis in the request. No yearly row was available to show a second spelling actually occurring, so no second animal was created. The current height 44 in is stored on Cocoa Puff.",
  },
  {
    kind: "merge",
    detail:
      "Cinnamon is Cinnamon Cocoa Puff, the cow who passed in 2022. One animal, status deceased. The current height 42 in is stored on her. No separate Cinnamon was created.",
  },
  {
    kind: "interpretation",
    detail:
      "The height list was written in lowercase (melody, rainy, sugar, cocoa puff, cinnamon cocoa puff). Those names are stored as Melody, Rainy, Sugar, Cocoa Puff, and Cinnamon Cocoa Puff.",
  },
  {
    kind: "interpretation",
    detail:
      "Melody 42 in, Rainy 50 in, Sugar 43 in, Cocoa Puff 44 in, and Cinnamon Cocoa Puff 42 in are current heights, not birth heights. Birth height is empty for all of them.",
  },
  {
    kind: "interpretation",
    detail:
      "Those five are recorded as female because the list is titled current cow heights. If cow was being used loosely for the whole herd, the sex could be wrong.",
  },
  {
    kind: "interpretation",
    detail:
      "Sugar is female because she is the dam of Teddy. The 2021 Sugar/Teddy row is dated September 19, 2021, as specified. Teddy's sex, breed, birth height, sire, and color are not recorded.",
  },
  {
    kind: "interpretation",
    detail:
      "Rainy, Tommy, Teddy, and Rocky are recorded as cattle because they are named as calves from the cow notebook who later became parents. Their own offspring are not named in the request, so none were added. Tommy, Teddy, and Rocky have sex unknown. A masculine name was not treated as a sex.",
  },
  {
    kind: "interpretation",
    detail:
      "Nessie is female because she gave birth. Status is deceased. She was bred through the fence to a Charolais named charis. Charis is an outside sire (free text on a breeding with no date), not a herd animal. Her calf was not created. Outcome on that breeding is 'gave birth'. No due date is calculated.",
  },
  {
    kind: "interpretation",
    detail:
      "Everyone except Cinnamon Cocoa Puff and Nessie is marked active. The request does not say they were sold or died. Cinnamon Cocoa Puff died in 2022 and Nessie was put down in 2023. Neither date has a month or day, so the status date is empty and the year is in the status note.",
  },
  {
    kind: "interpretation",
    detail:
      "Rocking Robins and Jackman are examples of outside bulls you can type in. They are not in the book, because the request does not tie them to a cow or a year.",
  },
  {
    kind: "unclear",
    detail:
      "A2 status and polled status are blank, not Untested. Untested would mean a test was considered. The text does not say either way.",
  },
  {
    kind: "unclear",
    detail:
      "The no-vaccines flag is off. An empty vaccine list is not the same as a decision that the animal received none.",
  },
  {
    kind: "unclear",
    detail:
      "Rows with a dash, meaning no calf that year, were not copied, because the yearly pages were not in the missing file. Pasting a notebook later treats a calf of '-' as a note on the dam, not as an animal.",
  },
  {
    kind: "interpretation",
    detail:
      "Heat cycles start at cattle 21 days, sheep 17, goats 21, pigs 21, and horses 21, as specified. Gestation, hoof interval, and halter-start age are app defaults you can change: cattle 283 / 180 / 60 days, sheep 147 / 120 / 30, goats 150 / 90 / 30, pigs 114 / 180 / 21, horses 340 / 42 / 14. They are not from the notebook. Halter status starts at Not started because training was not in the text. Teddy is the only seeded animal with a birth date, so he is the only one with a computed halter date, and that date is in the past.",
  },
]
