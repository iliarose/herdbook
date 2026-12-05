export const DEFAULT_MMF_BASE = "https://minimintfarm.com/api"

export class MmfError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "MmfError"
    this.status = status
  }
}

export type SiteAnimal = {
  id: string
  name: string
  nickname: string
  breed: string
  sex: string
  birthDate: string
  height: string
  heightKind: "" | "adult" | "birth"
  registration: string
  dam: string
  sire: string
  offspring: string
  price: string
  status: "for-sale" | "herd" | "pending" | "sold"
  tags: string[]
  description: string
}

export type SiteProduct = {
  id: string
  category: string
  name: string
  size: string
  price: string
  availability: string
  order: number | string
  description: string
}

export type SiteFavorite = {
  id: string
  name: string
  category: string
  description: string
  link: string
  priceNote: string
}

export type SiteRecipe = {
  id: string
  title: string
  slug: string
  summary: string
  prepTime: string
  cookTime: string
  servings: string
  ingredients: string[]
  steps: string[]
  notes: string
  tags: string[]
  datePublished: string
}

export function candidateUrls(baseUrl: string, path: string): string[] {
  const base = baseUrl.replace(/\/$/, "")
  const clean = path.replace(/^\//, "")
  const primary = `${base}/${clean}`
  if (base.includes("/index.php")) return [primary]
  if (base.endsWith("/api")) return [primary, `${base}/index.php/${clean}`]
  return [primary]
}

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === "object" && "error" in data && (data as { error: unknown }).error) {
    return String((data as { error: unknown }).error)
  }
  return `The website returned ${status}.`
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return { error: text.slice(0, 300) }
  }
}

export function createMmfClient(config: { baseUrl: string; apiKey: string }, fetchImpl: typeof fetch = fetch) {
  if (!config.apiKey) throw new MmfError("No website API key is saved.", 0)

  async function send(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown, overridden = false): Promise<unknown> {
    const urls = candidateUrls(config.baseUrl, path)
    let response: Response | null = null
    for (let i = 0; i < urls.length; i++) {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: "application/json",
      }
      let httpMethod: string = method
      if (overridden) {
        httpMethod = "POST"
        headers["X-HTTP-Method-Override"] = method
      }
      if (body !== undefined) headers["Content-Type"] = "application/json"
      response = await fetchImpl(urls[i], {
        method: httpMethod,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      })
      if (response.status === 404 && i < urls.length - 1) continue
      break
    }
    if (!response) throw new MmfError("The website did not respond.", 0)
    if (!overridden && (method === "PUT" || method === "DELETE") && [403, 405, 501].includes(response.status)) {
      return send(method, path, body, true)
    }
    const data = await readBody(response)
    if (!response.ok) throw new MmfError(errorMessage(data, response.status), response.status)
    return data
  }

  return {
    request: send,
    async uploadPhoto(path: string, file: { bytes: Uint8Array; filename: string; mime: string }, alt?: string) {
      const urls = candidateUrls(config.baseUrl, path)
      let response: Response | null = null
      for (let i = 0; i < urls.length; i++) {
        const form = new FormData()
        form.append("photo", new Blob([file.bytes as BlobPart], { type: file.mime }), file.filename)
        if (alt) form.append("alt", alt)
        response = await fetchImpl(urls[i], {
          method: "POST",
          headers: { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" },
          body: form,
        })
        if (response.status === 404 && i < urls.length - 1) continue
        break
      }
      if (!response) throw new MmfError("The website did not respond.", 0)
      const data = await readBody(response)
      if (!response.ok) throw new MmfError(errorMessage(data, response.status), response.status)
      return data
    },
  }
}

export type MmfClient = ReturnType<typeof createMmfClient>

export function assertPhoto(file: { name: string; type: string; size: number }) {
  const name = file.name.toLowerCase()
  if (name.endsWith(".heic") || name.endsWith(".heif") || file.type === "image/heic" || file.type === "image/heif") {
    throw new MmfError("HEIC photos are not accepted by the website. Save the photo as JPEG, PNG, or WebP and upload that.", 0)
  }
  const ok = ["image/jpeg", "image/png", "image/webp"].includes(file.type) || /\.(jpe?g|png|webp)$/.test(name)
  if (!ok) throw new MmfError("Upload a JPEG, PNG, or WebP photo.", 0)
  if (file.size > 8 * 1024 * 1024) throw new MmfError("That photo is over 8 MB.", 0)
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function namesMatch(localName: string, siteName: string): boolean {
  const fold = (value: string) => {
    const text = value.trim().toLowerCase().replace(/\s+/g, " ")
    return text === "hermonie" ? "hermione" : text
  }
  return fold(localName) === fold(siteName)
}

export function websiteBreed(breed: string | null | undefined): string {
  if (!breed) return ""
  if (breed.trim().toLowerCase() === "mini jersey") return "Miniature Jersey"
  return breed
}

export function heightText(inches: number | null | undefined): string {
  if (inches === null || inches === undefined || Number.isNaN(inches)) return ""
  const rounded = Math.round(inches * 10) / 10
  const shown = Number.isInteger(rounded) ? String(rounded) : String(rounded)
  return `${shown} inches`
}

export function registrationLine(animal: { registered: number | null; association: string | null; registration_number: string | null }): string {
  if (animal.registered !== 1) return ""
  return [animal.association, animal.registration_number].filter(Boolean).join(" ").trim()
}

export function suggestedWebsiteTags(animal: {
  a2_status: string | null
  polled_status: string | null
  registered: number | null
}): string[] {
  const tags: string[] = []
  if (animal.a2_status === "A2/A2") tags.push("A2")
  else if (animal.a2_status && animal.a2_status !== "untested") tags.push(animal.a2_status)
  if (animal.polled_status === "PP" || animal.polled_status === "Pp") tags.push("Polled")
  if (animal.registered === 1) tags.push("Registered")
  return tags
}
