import fs from "fs"
import path from "path"
import { onWorkers } from "./async-db"

type PhotoKv = {
  put(key: string, value: ArrayBuffer | Uint8Array): Promise<void>
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>
  delete(key: string): Promise<void>
}

function uploadDir(kind: string, ownerId: number) {
  return path.join(process.cwd(), "data", "uploads", kind, String(ownerId))
}

async function photoKv(): Promise<PhotoKv> {
  const { getCloudflareContext } = await import("@opennextjs/cloudflare")
  const { env } = await getCloudflareContext({ async: true })
  const kv = (env as { PHOTOS?: PhotoKv }).PHOTOS
  if (!kv) throw new Error("The PHOTOS KV binding is missing. Set it in wrangler.toml, then restart.")
  return kv
}

export async function savePhotoFile(kind: string, ownerId: number, filename: string, bytes: Uint8Array) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "-") || "photo.jpg"
  const stored = `${Date.now()}-${safe}`
  if (onWorkers()) {
    const key = `photo/${kind}/${ownerId}/${stored}`
    await (await photoKv()).put(key, bytes)
    return key
  }
  const dir = uploadDir(kind, ownerId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, stored), bytes)
  return stored
}

export async function readPhotoFile(kind: string, ownerId: number, filename: string) {
  if (onWorkers() || filename.startsWith("photo/")) {
    const bytes = await (await photoKv()).get(filename, "arrayBuffer")
    return bytes ? new Uint8Array(bytes) : null
  }
  const file = path.resolve(uploadDir(kind, ownerId), filename)
  const root = path.resolve(process.cwd(), "data", "uploads")
  if (!file.startsWith(root) || !fs.existsSync(file)) return null
  return new Uint8Array(fs.readFileSync(file))
}

export async function deletePhotoFile(kind: string, ownerId: number, filename: string) {
  if (onWorkers() || filename.startsWith("photo/")) {
    await (await photoKv()).delete(filename)
    return
  }
  const file = path.resolve(uploadDir(kind, ownerId), filename)
  const root = path.resolve(process.cwd(), "data", "uploads")
  if (file.startsWith(root)) fs.rmSync(file, { force: true })
}
