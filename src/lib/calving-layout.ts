import { parseLooseDate } from "./dates"
import { herdName } from "./seed-data"

export type LayoutCalf = {
  line: number
  year: number | null
  dam: string
  damAlias?: string
  calf: string
  calfAlias?: string
  sire: string | null
  sireAlias?: string
  birthDate: string | null
  heightIn: number | null
  warnings: string[]
}

export type LayoutNoCalf = {
  line: number
  year: number | null
  dam: string
  damAlias?: string
}

export type LayoutHeight = {
  line: number
  name: string
  aliasFrom?: string
  inches: number
  passedYear: number | null
  passedText: string | null
}

export type LayoutNarrative = {
  line: number
  year: number | null
  name: string
  aliasFrom?: string
  text: string
}

export type LayoutParse = {
  calves: LayoutCalf[]
  noCalves: LayoutNoCalf[]
  heights: LayoutHeight[]
  narratives: LayoutNarrative[]
  errors: string[]
}

const NO_CALF = new Set(["-", "—", "–", "none", "no", "no calf", "n/a", "na"])
const HEIGHT = /^(\d+(?:\.\d+)?)\s*in$/i

function columns(line: string): string[] {
  return line
    .trim()
    .split(/\s{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

function parseDateAndHeight(
  raw: string | undefined,
  fallbackYear: number | null,
): { birthDate: string | null; heightIn: number | null; warnings: string[] } {
  const warnings: string[] = []
  if (!raw || NO_CALF.has(raw.trim().toLowerCase())) return { birthDate: null, heightIn: null, warnings }
  let text = raw.trim()
  let heightIn: number | null = null
  const height = text.match(/(\d+(?:\.\d+)?)\s*in\s*$/i)
  if (height && height.index !== undefined) {
    heightIn = Number(height[1])
    text = text.slice(0, height.index).trim()
  }
  if (!text) return { birthDate: null, heightIn, warnings }
  const birthDate = parseLooseDate(text, fallbackYear)
  if (!birthDate) warnings.push(`Could not read the date "${raw.trim()}".`)
  return { birthDate, heightIn, warnings }
}

/** Read the pdftotext -layout calving pages: year sections, dam / calf / sire columns, and the current-height list. */
export function parseCalvingLayout(text: string): LayoutParse {
  const calves: LayoutCalf[] = []
  const noCalves: LayoutNoCalf[] = []
  const heights: LayoutHeight[] = []
  const narratives: LayoutNarrative[] = []
  const errors: string[] = []
  let sectionYear: number | null = null

  text.split(/\r?\n/).forEach((raw, index) => {
    const lineNo = index + 1
    const trimmed = raw.trim()
    if (!trimmed) return

    const yearHeader = /^(?:(20\d{2})\s+year|(20\d{2}))$/i.exec(trimmed)
    if (yearHeader) {
      sectionYear = Number(yearHeader[1] || yearHeader[2])
      return
    }
    if (/^\d{2}-20\d{2}$/.test(trimmed)) {
      sectionYear = null
      return
    }
    if (/^dams\s+calf\s+sire$/i.test(trimmed.replace(/\s+/g, " "))) return

    const parts = columns(raw)
    if (parts.length === 0) return

    if (parts.length >= 2 && HEIGHT.test(parts[1]) && parts.length <= 3) {
      const named = herdName(parts[0])
      const inches = Number(HEIGHT.exec(parts[1])?.[1])
      let passedYear: number | null = null
      const passedText = parts[2] ?? null
      const passed = passedText ? /passed in\s+(\d{2,4})/i.exec(passedText) : null
      if (passed) {
        const year = Number(passed[1])
        passedYear = year < 100 ? 2000 + year : year
      }
      heights.push({ line: lineNo, name: named.name, aliasFrom: named.aliasFrom, inches, passedYear, passedText })
      return
    }

    if (parts.length >= 2 && NO_CALF.has(parts[1].toLowerCase())) {
      const dam = herdName(parts[0])
      noCalves.push({ line: lineNo, year: sectionYear, dam: dam.name, damAlias: dam.aliasFrom })
      return
    }

    if (parts.length === 2 && parts[1].split(/\s+/).length >= 4) {
      const named = herdName(parts[0])
      narratives.push({ line: lineNo, year: sectionYear, name: named.name, aliasFrom: named.aliasFrom, text: parts[1] })
      return
    }

    if (parts.length >= 3 && !NO_CALF.has(parts[1].toLowerCase())) {
      const dam = herdName(parts[0])
      const calf = herdName(parts[1])
      const sireBlank = NO_CALF.has(parts[2].toLowerCase())
      const sire = sireBlank ? null : herdName(parts[2])
      const dated = parseDateAndHeight(parts.slice(3).join(" "), sectionYear)
      calves.push({
        line: lineNo,
        year: sectionYear,
        dam: dam.name,
        damAlias: dam.aliasFrom,
        calf: calf.name,
        calfAlias: calf.aliasFrom,
        sire: sire?.name ?? null,
        sireAlias: sire?.aliasFrom,
        birthDate: dated.birthDate,
        heightIn: dated.heightIn,
        warnings: dated.warnings,
      })
      return
    }

    errors.push(`Line ${lineNo}: could not read "${trimmed}".`)
  })

  return { calves, noCalves, heights, narratives, errors }
}
