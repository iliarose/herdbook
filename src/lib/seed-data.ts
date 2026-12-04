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

export function titleCaseName(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}

/** Alias spellings collapse to one cow. Everything else keeps its spelling, with a capital letter. */
export function herdName(raw: string): { name: string; aliasFrom?: string } {
  const canon = canonicalName(raw)
  const key = raw.trim().replace(/\s+/g, " ").toLowerCase()
  if (NAME_ALIASES[key]) return canon
  return { name: titleCaseName(canon.name) }
}

export const NOTEBOOK_LOG: { kind: "source" | "merge" | "interpretation" | "unclear"; detail: string }[] = [
  {
    kind: "source",
    detail:
      "Loaded from the calving notebook text (pdftotext -layout). Every named calf is a cattle animal. A dash year is a note on the dam, not an animal. Nessie’s 2023 line does not name a calf, so no calf was added for it.",
  },
  {
    kind: "merge",
    detail:
      "coco, cocoa, and cocoa puff are one cow, Cocoa Puff. Current height 44 in. She is the dam of Ferdanind, Hercules, Red, Roxy, and Ron.",
  },
  {
    kind: "merge",
    detail:
      "cinnamon is Cinnamon Cocoa Puff. Current height 42 in. The height line says 'passed in 22', read as died in 2022 with no month or day. She is Rocky’s dam (June 30, 2022), so she was alive at least that day. The death date itself is not written.",
  },
  {
    kind: "interpretation",
    detail:
      "The notebook is lowercase. Names are stored with a capital letter and the same spelling. Ferdanind and Hermonie were not corrected to Ferdinand or Hermione. Red is the calf’s name, because that word is in the calf column.",
  },
  {
    kind: "interpretation",
    detail:
      "The block under 2026 (melody 42 in, rainy 50 in, sugar 43 in, cocoa puff 44 in, cinnamon cocoa puff 42 in) is current height, not birth height.",
  },
  {
    kind: "interpretation",
    detail:
      "Rainy the 2023 calf (dam Sugar, sire Teddy, June 11, 2023, 21 in at birth) is the same Rainy who is a 2026 dam and whose current height is 50 in.",
  },
  {
    kind: "interpretation",
    detail:
      "The heading 21-2022 is a section covering 2021 and 2022, not an animal. 'sept, 19, 2021' is September 19, 2021. That row has no birth height. 'June 3,2022' is June 3, 2022. 'June 30 2022' is June 30, 2022. 'May 29,2025' is May 29, 2025, and that row has no birth height.",
  },
  {
    kind: "interpretation",
    detail:
      "A dam is female: Sugar, Melody, Cocoa Puff, Cinnamon Cocoa Puff, Rainy, and Nessie. A sire who is also a calf in this book is male and linked: Teddy, Tommy, and Rocky. Other calves stay sex unknown. A masculine name was not treated as a sex.",
  },
  {
    kind: "interpretation",
    detail:
      "Rocking Robins, Jackman, and Charis are outside sires (typed names), not herd animals. Rocking Robins sired Teddy and Nessie. Jackman sired Ferdanind and Rocky. Charis is the bull in Nessie’s 2023 line.",
  },
  {
    kind: "interpretation",
    detail:
      "Nessie’s 2023 line is the sentence 'got bred through the fence to a charis and had to put her down shortly after she gave birth.' She is deceased. No month or day. The breeding has no date, sire text Charis, outcome 'gave birth', and no due date. An earlier description of this notebook calls charis a Charolais. This pdftotext line does not spell Charolais, so breed is not stored.",
  },
  {
    kind: "interpretation",
    detail:
      "Sugar, Melody, and Cocoa Puff have no birth row. They are the dams at the start of the book. Everyone not marked dead is active.",
  },
  {
    kind: "interpretation",
    detail:
      "Dash years, stored as notes: Melody had no calf in 2023 (the sire column was also a dash). Sugar had no calf in 2025. Melody had no calf in 2025.",
  },
  {
    kind: "unclear",
    detail:
      "A2, polled, tag, breed, color, and the no-vaccines flag are blank. The notebook does not say. Halter training is Not started because it is not in the notebook. Cycle, gestation, hoof interval, and halter age are the app defaults, not notebook facts.",
  },
]
