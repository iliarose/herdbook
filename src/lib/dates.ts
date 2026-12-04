const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

export function todayISO(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function iso(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  return isIsoDate(value) ? value : null
}

/** Parse a date written the way a notebook or spreadsheet usually does. Month/day/year is read as US order. */
export function parseLooseDate(input: string, fallbackYear?: number | null): string | null {
  const s = input
    .trim()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .replace(/^([A-Za-z]+),\s+/, "$1 ")
  if (!s || s === "-" || s === "—" || s.toLowerCase() === "unknown") return null

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]))

  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s)
  if (m) {
    let year = Number(m[3])
    if (year < 100) year += year >= 70 ? 1900 : 2000
    return iso(year, Number(m[1]), Number(m[2]))
  }

  m = /^([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})$/.exec(s)
  if (m) {
    const month = MONTHS[m[1].toLowerCase()]
    if (!month) return null
    return iso(Number(m[3]), month, Number(m[2]))
  }

  m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(s)
  if (m) {
    const month = MONTHS[m[2].toLowerCase()]
    if (!month) return null
    return iso(Number(m[3]), month, Number(m[1]))
  }

  m = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(s)
  if (m && fallbackYear) {
    const month = MONTHS[m[1].toLowerCase()]
    if (!month) return null
    return iso(fallbackYear, month, Number(m[2]))
  }

  return null
}

export function addDays(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate) || !Number.isFinite(days)) {
    throw new Error(`Cannot add ${days} days to ${isoDate}`)
  }
  const [y, m, d] = isoDate.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days))
  return dt.toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number)
  const [ty, tm, td] = to.split("-").map(Number)
  const a = Date.UTC(fy, fm - 1, fd)
  const b = Date.UTC(ty, tm - 1, td)
  return Math.round((b - a) / 86_400_000)
}

export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "Date unknown"
  if (!isIsoDate(isoDate)) return isoDate
  const [y, m, d] = isoDate.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt)
}

export function relativeDay(isoDate: string, today: string): string {
  const days = daysBetween(today, isoDate)
  if (days === 0) return "today"
  if (days === 1) return "tomorrow"
  if (days === -1) return "yesterday"
  if (days > 1) return `in ${days} days`
  return `${Math.abs(days)} days overdue`
}
