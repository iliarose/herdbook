"use server"

import type { AsyncDb } from "./async-db"
import { requireOwner } from "./auth"
import { revalidatePath } from "next/cache"
import { getDb, nowStamp } from "./db"
import { assertPhoto, MmfError, slugify, type SiteFavorite, type SiteProduct, type SiteRecipe } from "./mmf"
import {
  clientFromSettings,
  getAnimalWeb,
  importCollection,
  publishAnimal,
  publishRecord,
  removeAnimalFromWebsite,
  removeRecord,
  deletePhotoFile,
  savePhotoFile,
  saveWebsiteSettings,
  toSiteAnimal,
} from "./mmf-sync"

export type ActionResult = { error: string } | { ok: true; message?: string }

function text(form: FormData, key: string): string | null {
  const value = form.get(key)
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function refresh() {
  revalidatePath("/", "layout")
}

function asLines(value: string | null): string[] {
  return (value || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}

export async function saveMmfSettings(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const base = text(form, "base_url") || "https://minimintfarm.com/api"
  await saveWebsiteSettings(await getDb(), base, text(form, "api_key"))
  refresh()
  return { ok: true, message: "Website settings saved on this machine. The key stays in the database and is not shown again." }
}

export async function testWebsiteConnection(): Promise<ActionResult> {
  await requireOwner()
  try {
    const rows = (await clientFromSettings()).request("GET", "/animals")
    const count = Array.isArray(rows) ? rows.length : 0
    return { ok: true, message: `Connected. The website returned ${count} animal${count === 1 ? "" : "s"}.` }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not reach the website." }
  }
}

async function saveAnimalWebsiteFields(form: FormData, id: number) {
  const tags = (text(form, "website_tags") || "").split(",").map((tag) => tag.trim()).filter(Boolean)
  await (await getDb())
    .prepare(
      `UPDATE animals
       SET website_status = ?, website_price = ?, website_description = ?, website_tags = ?, website_nickname = ?, website_sex = ?
       WHERE id = ?`,
    )
    .run(text(form, "website_status") || "herd", text(form, "website_price"), text(form, "website_description"), JSON.stringify(tags), text(form, "website_nickname"), text(form, "website_sex"), id)
}

export async function saveAnimalWebsite(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = Number(text(form, "id"))
  if (!await getAnimalWeb(await getDb(), id)) return { error: "That animal is no longer in the book." }
  saveAnimalWebsiteFields(form, id)
  refresh()
  return { ok: true, message: "Website details saved in Herd Book. The farm site was not changed." }
}

export async function publishAnimalAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = Number(text(form, "id"))
  if (!await getAnimalWeb(await getDb(), id)) return { error: "That animal is no longer in the book." }
  saveAnimalWebsiteFields(form, id)
  try {
    await publishAnimal(id)
    refresh()
    return { ok: true, message: "Published to the website." }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE animals SET website_sync_error = ? WHERE id = ?").run(message, id)
    refresh()
    return { error: `Saved here. The website was not updated: ${message}` }
  }
}

export async function removeAnimalWebsiteAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = Number(text(form, "id"))
  try {
    await removeAnimalFromWebsite(id)
    refresh()
    return { ok: true, message: "Removed from the website. The herd record is still here." }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The website was not updated." }
  }
}

export async function uploadWebsitePhoto(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const kind = text(form, "kind") || "animal"
  const ownerId = Number(text(form, "owner_id"))
  const file = form.get("photo")
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo." }
  try {
    assertPhoto({ name: file.name, type: file.type, size: file.size })
  } catch (error) {
    return { error: error instanceof MmfError ? error.message : "That photo cannot be uploaded." }
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const userId = (await requireOwner()).userId
  const stored = await savePhotoFile(userId, kind, ownerId, file.name, bytes)
  await (await getDb())
    .prepare("INSERT INTO website_photos (kind, owner_id, filename, alt, mime, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(kind, ownerId, stored, text(form, "alt"), file.type || "image/jpeg", nowStamp(), userId)
  refresh()
  return { ok: true, message: "Photo saved in Herd Book. Publish or update to send it to the website." }
}

export async function deleteWebsitePhoto(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = Number(text(form, "photo_id"))
  const db = await getDb()
  const userId = (await requireOwner()).userId
  const photo = await db.prepare("SELECT * FROM website_photos WHERE id = ? AND user_id = ?").get(id, userId) as
    | { id: number; kind: string; owner_id: number; filename: string; remote_name: string | null }
    | undefined
  if (!photo) return { error: "That photo is already gone." }
  if (photo.remote_name) {
    const owner = await ownerSiteId(db, photo.kind, photo.owner_id)
    if (owner) {
      try {
        const collection = photo.kind === "animal" ? "animals" : photo.kind === "product" ? "products" : photo.kind === "favorite" ? "favorites" : "recipes"
        await (await clientFromSettings()).request("DELETE", `/${collection}/${encodeURIComponent(owner)}/photos/${encodeURIComponent(photo.remote_name)}`)
      } catch (error) {
        return { error: error instanceof Error ? error.message : "The website photo was not removed." }
      }
    }
  }
  await deletePhotoFile(userId, photo.kind, photo.owner_id, photo.filename)
  await db.prepare("DELETE FROM website_photos WHERE id = ? AND user_id = ?").run(id, userId)
  refresh()
  return { ok: true, message: "Photo removed." }
}

async function ownerSiteId(db: AsyncDb, kind: string, ownerId: number): Promise<string | null> {
  const table = kind === "animal" ? "animals" : kind === "product" ? "farm_products" : kind === "favorite" ? "farm_favorites" : "farm_recipes"
  const row = await db.prepare(`SELECT website_id FROM ${table} WHERE id = ?`).get(ownerId) as { website_id: string | null } | undefined
  return row?.website_id ?? null
}

export async function linkWebsiteAnimalsAction(): Promise<ActionResult> {
  await requireOwner()
  try {
    const notes = await linkAnimals()
    refresh()
    return { ok: true, message: notes.join(" ") || "No animals were returned." }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not read the website." }
  }
}

async function linkAnimals() {
  const { linkAnimalsFromWebsite } = await import("./mmf-sync")
  return await linkAnimalsFromWebsite()
}

export async function importWebsiteCollection(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const kind = text(form, "kind")
  if (kind !== "product" && kind !== "favorite" && kind !== "recipe") return { error: "Choose products, favorites, or recipes." }
  const pathName = kind === "product" ? "/products" : kind === "favorite" ? "/favorites" : "/recipes"
  try {
    const rows = (await (await clientFromSettings()).request("GET", pathName)) as SiteProduct[] | SiteFavorite[] | SiteRecipe[]
    const added = await importCollection(await getDb(), kind, Array.isArray(rows) ? rows : [])
    refresh()
    return { ok: true, message: `Imported ${added} ${kind}${added === 1 ? "" : "s"} into Herd Book. The website was not changed.` }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not read the website." }
  }
}

export async function saveProduct(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = text(form, "id")
  const db = await getDb()
  const fields = {
    category: text(form, "category") || "",
    name: text(form, "name") || "",
    size: text(form, "size"),
    price: text(form, "price"),
    availability: text(form, "availability"),
    sort_order: Number(text(form, "sort_order") || 0),
    description: text(form, "description"),
  }
  if (!fields.name) return { error: "A product needs a name." }
  if (id) await db.prepare("UPDATE farm_products SET category=@category, name=@name, size=@size, price=@price, availability=@availability, sort_order=@sort_order, description=@description WHERE id=@id").run({ ...fields, id: Number(id) })
  else await db.prepare("INSERT INTO farm_products (category, name, size, price, availability, sort_order, description) VALUES (@category, @name, @size, @price, @availability, @sort_order, @description)").run(fields)
  refresh()
  return { ok: true, message: "Product saved in Herd Book." }
}

export async function publishProductAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const saved = await saveProduct(form)
  if ("error" in saved) return saved
  const id = Number(text(form, "id") || lastId("farm_products"))
  const row = await (await getDb()).prepare("SELECT * FROM farm_products WHERE id = ?").get(id) as Record<string, unknown>
  try {
    await publishRecord("product", id, {
      id: row.website_id || slugify(String(row.name)),
      category: row.category,
      name: row.name,
      size: row.size || "",
      price: row.price || "",
      availability: row.availability || "",
      order: row.sort_order || 0,
      description: row.description || "",
    })
    refresh()
    return { ok: true, message: "Product published. The category must already exist on the site." }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE farm_products SET sync_error = ? WHERE id = ?").run(message, id)
    return { error: `Saved here. The website was not updated: ${message}` }
  }
}

export async function removeProductAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  try {
    await removeRecord("product", Number(text(form, "id")))
    refresh()
    return { ok: true, message: "Removed from the website." }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The website was not updated." }
  }
}

export async function saveFavorite(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const id = text(form, "id")
  const fields = {
    name: text(form, "name") || "",
    category: text(form, "category"),
    description: text(form, "description"),
    link: text(form, "link"),
    price_note: text(form, "price_note"),
  }
  if (!fields.name) return { error: "A favorite needs a name." }
  const db = await getDb()
  if (id) await db.prepare("UPDATE farm_favorites SET name=@name, category=@category, description=@description, link=@link, price_note=@price_note WHERE id=@id").run({ ...fields, id: Number(id) })
  else await db.prepare("INSERT INTO farm_favorites (name, category, description, link, price_note) VALUES (@name, @category, @description, @link, @price_note)").run(fields)
  refresh()
  return { ok: true, message: "Favorite saved in Herd Book." }
}

export async function publishFavoriteAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const saved = await saveFavorite(form)
  if ("error" in saved) return saved
  const id = Number(text(form, "id") || lastId("farm_favorites"))
  const row = await (await getDb()).prepare("SELECT * FROM farm_favorites WHERE id = ?").get(id) as Record<string, string | null>
  try {
    await publishRecord("favorite", id, {
      id: row.website_id || slugify(row.name || "favorite"),
      name: row.name,
      category: row.category || "",
      description: row.description || "",
      link: row.link || "",
      priceNote: row.price_note || "",
    })
    refresh()
    return { ok: true, message: "Favorite published." }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE farm_favorites SET sync_error = ? WHERE id = ?").run(message, id)
    return { error: `Saved here. The website was not updated: ${message}` }
  }
}

export async function removeFavoriteAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  try {
    await removeRecord("favorite", Number(text(form, "id")))
    refresh()
    return { ok: true, message: "Removed from the website." }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The website was not updated." }
  }
}

export async function saveRecipe(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const title = text(form, "title") || ""
  if (!title) return { error: "A recipe needs a title." }
  const slug = text(form, "slug") || slugify(title)
  const fields = {
    title,
    slug,
    summary: text(form, "summary"),
    prep_time: text(form, "prep_time"),
    cook_time: text(form, "cook_time"),
    servings: text(form, "servings"),
    ingredients: JSON.stringify(asLines(text(form, "ingredients"))),
    steps: JSON.stringify(asLines(text(form, "steps"))),
    notes: text(form, "notes"),
    tags: JSON.stringify(asLines(text(form, "tags"))),
    date_published: text(form, "date_published"),
  }
  const id = text(form, "id")
  const db = await getDb()
  if (id) await db.prepare("UPDATE farm_recipes SET title=@title, slug=@slug, summary=@summary, prep_time=@prep_time, cook_time=@cook_time, servings=@servings, ingredients=@ingredients, steps=@steps, notes=@notes, tags=@tags, date_published=@date_published WHERE id=@id").run({ ...fields, id: Number(id) })
  else await db.prepare("INSERT INTO farm_recipes (title, slug, summary, prep_time, cook_time, servings, ingredients, steps, notes, tags, date_published) VALUES (@title, @slug, @summary, @prep_time, @cook_time, @servings, @ingredients, @steps, @notes, @tags, @date_published)").run(fields)
  refresh()
  return { ok: true, message: "Recipe saved in Herd Book." }
}

export async function publishRecipeAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  const saved = await saveRecipe(form)
  if ("error" in saved) return saved
  const id = Number(text(form, "id") || lastId("farm_recipes"))
  const row = await (await getDb()).prepare("SELECT * FROM farm_recipes WHERE id = ?").get(id) as Record<string, string | null>
  const slug = row.slug || slugify(row.title || "recipe")
  try {
    await publishRecord("recipe", id, {
      id: row.website_id || slug,
      title: row.title,
      slug,
      summary: row.summary || "",
      prepTime: row.prep_time || "",
      cookTime: row.cook_time || "",
      servings: row.servings || "",
      ingredients: JSON.parse(row.ingredients || "[]"),
      steps: JSON.parse(row.steps || "[]"),
      notes: row.notes || "",
      tags: JSON.parse(row.tags || "[]"),
      datePublished: row.date_published || "",
    })
    refresh()
    return { ok: true, message: `Recipe published. The page is recipe.html?id=${slug}.` }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website request failed"
    await (await getDb()).prepare("UPDATE farm_recipes SET sync_error = ? WHERE id = ?").run(message, id)
    return { error: `Saved here. The website was not updated: ${message}` }
  }
}

export async function removeRecipeAction(form: FormData): Promise<ActionResult> {
  await requireOwner()
  try {
    await removeRecord("recipe", Number(text(form, "id")))
    refresh()
    return { ok: true, message: "Removed from the website." }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The website was not updated." }
  }
}

async function lastId(table: string): Promise<number> {
  const row = await (await getDb()).prepare(`SELECT id FROM ${table} ORDER BY id DESC LIMIT 1`).get() as { id: number }
  return row.id
}

export async function previewToSiteAnimal(id: number) {
  await requireOwner()
  const animal = await getAnimalWeb(await getDb(), id)
  if (!animal) return null
  return await toSiteAnimal(await getDb(), animal)
}
