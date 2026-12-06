import fs from "fs"
import path from "path"
import { NextResponse } from "next/server"
import { currentSession } from "@/lib/auth"
import { getDb } from "@/lib/db"
import { uploadDir } from "@/lib/mmf-sync"

export const dynamic = "force-dynamic"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await currentSession())) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  const { id } = await context.params
  const photo = getDb().prepare("SELECT kind, owner_id, filename, mime FROM website_photos WHERE id = ?").get(Number(id)) as
    | { kind: string; owner_id: number; filename: string; mime: string }
    | undefined
  if (!photo) return new Response("Not found", { status: 404 })
  const root = path.join(process.cwd(), "data", "uploads")
  const file = path.resolve(uploadDir(photo.kind, photo.owner_id), photo.filename)
  if (!file.startsWith(root) || !fs.existsSync(file)) return new Response("Not found", { status: 404 })
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": photo.mime || "application/octet-stream" } })
}
