import { NextResponse } from "next/server"
import { currentSession } from "@/lib/auth"
import { getDb } from "@/lib/db"
import { readPhotoFile } from "@/lib/photos"

export const dynamic = "force-dynamic"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await currentSession())) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  const { id } = await context.params
  const photo = await (await getDb()).prepare("SELECT kind, owner_id, filename, mime FROM website_photos WHERE id = ?").get(Number(id)) as
    | { kind: string; owner_id: number; filename: string; mime: string }
    | undefined
  if (!photo) return new Response("Not found", { status: 404 })
  const bytes = await readPhotoFile(photo.kind, photo.owner_id, photo.filename)
  if (!bytes) return new Response("Not found", { status: 404 })
  return new Response(Buffer.from(bytes), { headers: { "Content-Type": photo.mime || "application/octet-stream" } })
}
