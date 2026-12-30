import type { AsyncDb } from "./async-db"
import { getDb, nowStamp } from "./db"
import { readPhotoFile } from "./photos"
import {
  createMmfClient,
  heightText,
  namesMatch,
  registrationLine,
  slugify,
  websiteBreed,
  type MmfClient,
  type SiteAnimal,
  type SiteFavorite,
  type SiteProduct,
  type SiteRecipe,
  MmfError,
} from "./mmf"
import type { Animal, Sex } from "./types"

export type AnimalWeb = Animal & {
  website_id: string | null
  website_published: number
  website_status: string | null
  website_price: string | null
  website_description: string | null
  website_tags: string | null
  website_nickname: string | null
  website_sex: string | null
  website_last_synced: string | null
  website_sync_error: string | null
  website_status_before_sale: string | null
}

const DEFAULT_BASE = "https://minimintfarm.com/api"

export async function websiteSettings(db?: AsyncDb) {
  db = db ?? (await getDb())
  const base = (await meta(db, "mmf_base_url")) || process.env.MMF_API_BASE || DEFAULT_BASE
  const envKey = process.env.MMF_API_KEY?.trim() || ""
  const savedKey = (await meta(db, "mmf_api_key")) || ""
  return {
    baseUrl: base,
    hasKey: Boolean(envKey || savedKey),
    keyFromEnv: Boolean(envKey),
  }
}

export async function saveWebsiteSettings(db: AsyncDb, baseUrl: string, apiKey: string | null) {
  await setMeta(db, "mmf_base_url", baseUrl.trim() || DEFAULT_BASE)
  if (apiKey && apiKey.trim()) await setMeta(db, "mmf_api_key", apiKey.trim())
}

async function meta(db: AsyncDb, key: string): Promise<string> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined
  return row?.value ?? ""
}

async function setMeta(db: AsyncDb, key: string, value: string) {
  await db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value)
}

export async function clientFromSettings(db?: AsyncDb, fetchImpl?: typeof fetch): Promise<MmfClient> {
  db = db ?? (await getDb())
  const envKey = process.env.MMF_API_KEY?.trim() || ""
  const apiKey = envKey || (await meta(db, "mmf_api_key"))
  const baseUrl = process.env.MMF_API_BASE?.trim() || (await meta(db, "mmf_base_url")) || DEFAULT_BASE
  return createMmfClient({ baseUrl, apiKey }, fetchImpl)
}

function sexText(sex: Sex, custom: string | null): string {
  if (custom && custom.trim()) return custom.trim()
  if (sex === "female") return "Female"
  if (sex === "male") return "Male"
  return ""
}

function tagsOf(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return raw.split(",").map((part) => part.trim()).filter(Boolean)
  }
}

export async function offspringNames(db: AsyncDb, animal: { id: number; name: string }): Promise<string> {
  const rows = await db
    .prepare(
      `SELECT name FROM animals
       WHERE id != ?
         AND (
           dam_animal_id = ? OR sire_animal_id = ?
           OR (dam_animal_id IS NULL AND lower(dam_name) = lower(?))
           OR (sire_animal_id IS NULL AND lower(sire_name) = lower(?))
         )
       ORDER BY name COLLATE NOCASE`,
    )
    .all(animal.id, animal.id, animal.id, animal.name, animal.name) as { name: string }[]
  return rows.map((row) => row.name).join(", ")
}

export async function toSiteAnimal(db: AsyncDb, animal: AnimalWeb): Promise<SiteAnimal> {
  const adult = animal.current_height_in
  const birth = animal.birth_height_in
  const heightKind = adult !== null && adult !== undefined ? "adult" : birth !== null && birth !== undefined ? "birth" : ""
  const inches = heightKind === "adult" ? adult : heightKind === "birth" ? birth : null
  return {
    id: animal.website_id || slugify(animal.name),
    name: animal.name,
    nickname: animal.website_nickname || "",
    breed: websiteBreed(animal.breed),
    sex: sexText(animal.sex, animal.website_sex),
    birthDate: animal.birth_date || "",
    height: heightText(inches),
    heightKind,
    registration: registrationLine(animal),
    dam: animal.dam_name || "",
    sire: animal.sire_name || "",
    offspring: await offspringNames(db, animal),
    price: animal.website_price || "",
    status: (animal.website_status as SiteAnimal["status"]) || "herd",
    tags: tagsOf(animal.website_tags),
    description: animal.website_description || "",
  }
}

export async function getAnimalWeb(db: AsyncDb, id: number): Promise<AnimalWeb | undefined> {
  return await db.prepare("SELECT * FROM animals WHERE id = ? AND user_id = 1").get(id) as AnimalWeb | undefined
}

export async function publishAnimal(id: number, client?: MmfClient, db?: AsyncDb) {
  db = db ?? (await getDb())
  const animal = await getAnimalWeb(db, id)
  if (!animal) throw new MmfError("That animal is no longer in the book.", 0)
  const api = client ?? await clientFromSettings(db)
  const payload = await toSiteAnimal(db, animal)
  if (animal.website_id) {
    await api.request("PUT", `/animals/${encodeURIComponent(animal.website_id)}`, payload)
  } else {
    await api.request("POST", "/animals", payload)
    await db.prepare("UPDATE animals SET website_id = ? WHERE id = ?").run(payload.id, id)
  }
  await pushPendingPhotos(db, api, "animal", id, payload.id)
  await db.prepare("UPDATE animals SET website_published = 1, website_last_synced = ?, website_sync_error = NULL WHERE id = ?").run(nowStamp(), id)
}

export async function removeAnimalFromWebsite(id: number, client?: MmfClient, db?: AsyncDb) {
  db = db ?? (await getDb())
  const animal = await getAnimalWeb(db, id)
  if (!animal?.website_id) {
    await db.prepare("UPDATE animals SET website_published = 0, website_sync_error = NULL WHERE id = ?").run(id)
    return
  }
  const api = client ?? await clientFromSettings(db)
  await api.request("DELETE", `/animals/${encodeURIComponent(animal.website_id)}`)
  await db.prepare(
    "UPDATE animals SET website_id = NULL, website_published = 0, website_last_synced = NULL, website_sync_error = NULL WHERE id = ?",
  ).run(id)
}

export async function syncSoldStatus(id: number, next: "sold" | string, client?: MmfClient, db?: AsyncDb): Promise<string | null> {
  db = db ?? (await getDb())
  const animal = await getAnimalWeb(db, id)
  if (!animal?.website_id) return null
  const api = client ?? await clientFromSettings(db)
  if (next === "sold" && animal.website_status && animal.website_status !== "sold" && !animal.website_status_before_sale) {
    await db.prepare("UPDATE animals SET website_status_before_sale = ? WHERE id = ?").run(animal.website_status, id)
  }
  const restored = next === "sold" ? "sold" : animal.website_status_before_sale || next || "herd"
  await db.prepare("UPDATE animals SET website_status = ?, website_status_before_sale = CASE WHEN ? = 'sold' THEN website_status_before_sale ELSE NULL END WHERE id = ?").run(
    restored,
    next,
    id,
  )
  try {
    const current = (await getAnimalWeb(db, id))!
    const payload = await toSiteAnimal(db, current)
    await api.request("PUT", `/animals/${encodeURIComponent(current.website_id || payload.id)}`, payload)
    await db.prepare("UPDATE animals SET website_last_synced = ?, website_sync_error = NULL WHERE id = ?").run(nowStamp(), id)
    return null
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await db.prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    return message
  }
}

export async function applyAnimalLinks(db: AsyncDb, remote: SiteAnimal[]): Promise<string[]> {
  const locals = await db.prepare("SELECT id, name, website_id, website_status FROM animals WHERE user_id = 1").all() as {
    id: number
    name: string
    website_id: string | null
    website_status: string | null
  }[]
  const notes: string[] = []
  for (const site of remote) {
    const matches = locals.filter((local) => namesMatch(local.name, site.name))
    if (matches.length === 0) {
      notes.push(`${site.name} is on the website and was not matched to an animal in this book. Nothing was created or changed on the website.`)
      continue
    }
    if (matches.length > 1) {
      notes.push(`${site.name} matches more than one animal here, so it was not linked.`)
      continue
    }
    const local = matches[0]
    if (local.name.toLowerCase() === "hermonie") {
      await db.prepare("UPDATE animals SET name = 'Hermione' WHERE id = ? AND user_id = 1").run(local.id)
      await db.prepare("UPDATE animals SET dam_name = 'Hermione' WHERE user_id = 1 AND lower(dam_name) = 'hermonie'").run()
      await db.prepare("UPDATE animals SET sire_name = 'Hermione' WHERE user_id = 1 AND lower(sire_name) = 'hermonie'").run()
      local.name = "Hermione"
      notes.push("Renamed Hermonie to Hermione to match the website spelling. The website record was not edited.")
    }
    if (!local.website_id) {
      await db.prepare(
        `UPDATE animals
         SET website_id = ?, website_published = 1, website_status = ?, website_price = ?, website_description = ?, website_tags = ?, website_last_synced = ?, website_sync_error = NULL
         WHERE id = ?`,
      ).run(site.id, site.status || "herd", site.price || "", site.description || "", JSON.stringify(site.tags || []), nowStamp(), local.id)
    } else {
      await db.prepare("UPDATE animals SET website_id = ?, website_published = 1, website_last_synced = ? WHERE id = ?").run(site.id, nowStamp(), local.id)
    }
    notes.push(`Linked ${local.name} to website id ${site.id} (${site.status}). The website was not changed.`)
  }
  return notes
}

export async function linkAnimalsFromWebsite(client?: MmfClient, db?: AsyncDb) {
  db = db ?? (await getDb())
  const api = client ?? await clientFromSettings(db)
  const remote = (await api.request("GET", "/animals")) as SiteAnimal[]
  return await applyAnimalLinks(db, Array.isArray(remote) ? remote : [])
}

type PhotoRow = { id: number; filename: string; alt: string | null; mime: string; remote_name: string | null }

async function pushPendingPhotos(db: AsyncDb, api: MmfClient, kind: string, ownerId: number, siteId: string) {
  const photos = await db
    .prepare("SELECT * FROM website_photos WHERE kind = ? AND owner_id = ? AND remote_name IS NULL")
    .all(kind, ownerId) as PhotoRow[]
  for (const photo of photos) {
    const bytes = await readPhotoFile(1, kind, ownerId, photo.filename)
    if (!bytes) continue
    const result = (await api.uploadPhoto(`/${collectionPath(kind)}/${encodeURIComponent(siteId)}/photos`, {
      bytes,
      filename: photo.filename,
      mime: photo.mime,
    }, photo.alt || undefined)) as { filename?: string; name?: string } | null
    const remote = result?.filename || result?.name || photo.filename
    await db.prepare("UPDATE website_photos SET remote_name = ? WHERE id = ?").run(remote, photo.id)
  }
}

function collectionPath(kind: string): string {
  if (kind === "animal") return "animals"
  if (kind === "product") return "products"
  if (kind === "favorite") return "favorites"
  return "recipes"
}

export async function listPhotos(kind: string, ownerId: number, db?: AsyncDb) {
  db = db ?? (await getDb())
  return await db.prepare("SELECT id, filename, alt, remote_name FROM website_photos WHERE kind = ? AND owner_id = ? ORDER BY id").all(kind, ownerId) as {
    id: number
    filename: string
    alt: string | null
    remote_name: string | null
  }[]
}

export { deletePhotoFile, readPhotoFile, savePhotoFile } from "./photos"

export async function publishRecord(
  kind: "product" | "favorite" | "recipe",
  id: number,
  payload: Record<string, unknown>,
  client?: MmfClient,
  db?: AsyncDb,
) {
  db = db ?? (await getDb())
  const table = kind === "product" ? "farm_products" : kind === "favorite" ? "farm_favorites" : "farm_recipes"
  const row = await db.prepare(`SELECT website_id FROM ${table} WHERE id = ?`).get(id) as { website_id: string | null } | undefined
  if (!row) throw new MmfError("That record is gone.", 0)
  const api = client ?? await clientFromSettings(db)
  const siteId = String(row.website_id || payload.id)
  if (row.website_id) await api.request("PUT", `/${collectionPath(kind)}/${encodeURIComponent(row.website_id)}`, { ...payload, id: row.website_id })
  else {
    await api.request("POST", `/${collectionPath(kind)}`, { ...payload, id: siteId })
    await db.prepare(`UPDATE ${table} SET website_id = ? WHERE id = ?`).run(siteId, id)
  }
  await pushPendingPhotos(db, api, kind, id, siteId)
  await db.prepare(`UPDATE ${table} SET last_synced = ?, sync_error = NULL WHERE id = ?`).run(nowStamp(), id)
}

export async function removeRecord(kind: "product" | "favorite" | "recipe", id: number, client?: MmfClient, db?: AsyncDb) {
  db = db ?? (await getDb())
  const table = kind === "product" ? "farm_products" : kind === "favorite" ? "farm_favorites" : "farm_recipes"
  const row = await db.prepare(`SELECT website_id FROM ${table} WHERE id = ?`).get(id) as { website_id: string | null } | undefined
  if (!row) return
  if (row.website_id) {
    const api = client ?? await clientFromSettings(db)
    await api.request("DELETE", `/${collectionPath(kind)}/${encodeURIComponent(row.website_id)}`)
  }
  await db.prepare(`UPDATE ${table} SET website_id = NULL, last_synced = NULL, sync_error = NULL WHERE id = ?`).run(id)
}

export async function importCollection(db: AsyncDb, kind: "product" | "favorite" | "recipe", rows: Array<SiteProduct | SiteFavorite | SiteRecipe>): Promise<number> {
  let added = 0
  for (const row of rows) {
    if (kind === "product") {
      const item = row as SiteProduct
      const existing = await db.prepare("SELECT id FROM farm_products WHERE website_id = ?").get(item.id) as { id: number } | undefined
      if (existing) continue
      await db.prepare(
        `INSERT INTO farm_products (website_id, category, name, size, price, availability, sort_order, description, last_synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(item.id, item.category || "", item.name || "", item.size || "", item.price || "", item.availability || "", Number(item.order) || 0, item.description || "", nowStamp())
      added++
    } else if (kind === "favorite") {
      const item = row as SiteFavorite
      const existing = await db.prepare("SELECT id FROM farm_favorites WHERE website_id = ?").get(item.id) as { id: number } | undefined
      if (existing) continue
      await db.prepare(
        `INSERT INTO farm_favorites (website_id, name, category, description, link, price_note, last_synced)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(item.id, item.name || "", item.category || "", item.description || "", item.link || "", item.priceNote || "", nowStamp())
      added++
    } else {
      const item = row as SiteRecipe
      const existing = await db.prepare("SELECT id FROM farm_recipes WHERE website_id = ? OR slug = ?").get(item.id, item.slug || item.id) as { id: number } | undefined
      if (existing) continue
      await db.prepare(
        `INSERT INTO farm_recipes (website_id, title, slug, summary, prep_time, cook_time, servings, ingredients, steps, notes, tags, date_published, last_synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        item.id,
        item.title || "",
        item.slug || item.id,
        item.summary || "",
        item.prepTime || "",
        item.cookTime || "",
        item.servings || "",
        JSON.stringify(item.ingredients || []),
        JSON.stringify(item.steps || []),
        item.notes || "",
        JSON.stringify(item.tags || []),
        item.datePublished || "",
        nowStamp(),
      )
      added++
    }
  }
  return added
}
