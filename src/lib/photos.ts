import fs from "fs"
import path from "path"
import { onWorkers } from "./async-db"

type PhotoKv = {
  put(key: string, value: ArrayBuffer | Uint8Array): Promise<void>
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>
  delete(key: string): Promise<void>
}

function uploadDir(userId: number, kind: string, ownerId: number) {
  return path.join(process.cwd(), "data", "uploads", `user_${userId}`, kind, String(ownerId))
}

function legacyDir(kind: string, ownerId: number) {
  return path.join(process.cwd(), "data", "uploads", kind, String(ownerId))
}

async function photoKv(): Promise<PhotoKv> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare")
  const { env } = await getCloudflareContext({ async: true })
  const kv = (env as { PHOTOS?: PhotoKv }).PHOTOS
  if (!kv) throw new Error("The PHOTOS KV binding is missing. Set it in wrangler.toml, then restart.")
  return kv
}

export async function savePhotoFile(userId: number, kind: string, ownerId: number, filename: string, bytes: Uint8Array) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "-") || "photo.jpg"
  const stored = `${Date.now()}-${safe}`
  if (onWorkers()) {
    const key = `user_${userId}/photo/${kind}/${ownerId}/${stored}`
    await (await photoKv()).put(key, bytes)
    return key
  }
  const dir = uploadDir(userId, kind, ownerId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, stored), bytes)
  return stored
}

function legacyReadable(userId: number, filename: string) {
  if (filename.startsWith(`user_${userId}/`)) return true
  if (userId === 1 && (filename.startsWith("photo/") || !filename.includes("/"))) return true
  return false
}

export async function readPhotoFile(userId: number, kind: string, ownerId: number, filename: string) {
  if (!legacyReadable(userId, filename) && !filename.startsWith(`user_${userId}/`)) return null
  if (onWorkers() || filename.startsWith("photo/") || filename.startsWith("user_")) {
    const bytes = await (await photoKv()).get(filename, "arrayBuffer")
    return bytes ? new Uint8Array(bytes) : null
  }
  const preferred = path.resolve(uploadDir(userId, kind, ownerId), filename)
  const legacy = path.resolve(legacyDir(kind, ownerId), filename)
  const root = path.resolve(process.cwd(), "data", "uploads")
  const file = fs.existsSync(preferred) ? preferred : userId === 1 ? legacy : preferred
  if (!file.startsWith(root) || !fs.existsSync(file)) return null
  return new Uint8Array(fs.readFileSync(file))
}

export async function deletePhotoFile(userId: number, kind: string, ownerId: number, filename: string) {
  if (!legacyReadable(userId, filename) && !filename.startsWith(`user_${userId}/`)) return
  if (onWorkers() || filename.startsWith("photo/") || filename.startsWith("user_")) {
    await (await photoKv()).delete(filename)
    return
  }
  const root = path.resolve(process.cwd(), "data", "uploads")
  for (const file of [path.resolve(uploadDir(userId, kind, ownerId), filename), userId === 1 ? path.resolve(legacyDir(kind, ownerId), filename) : ""]) {
    if (file && file.startsWith(root)) fs.rmSync(file, { force: true })
  }
}
