import { NextResponse } from "next/server"
import { currentSession } from "@/lib/auth"
import { getAnimal } from "@/lib/db"
import { readPhotoFile } from "@/lib/photos"

export const dynamic = "force-dynamic"

function sheetMime(name: string) {
  if (/\.csv$/i.test(name)) return "text/csv; charset=utf-8"
  if (/\.xls$/i.test(name) && !/\.xlsx$/i.test(name)) return "application/vnd.ms-excel"
  return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await currentSession())) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  const { id } = await context.params
  const session = await currentSession()
  const animal = await getAnimal(Number(id))
  if (!session || !animal?.cut_sheet_key) return new Response("Not found", { status: 404 })
  const bytes = await readPhotoFile(session.userId, "cut-sheet", animal.id, animal.cut_sheet_key)
  if (!bytes) return new Response("Not found", { status: 404 })
  const name = animal.cut_sheet_name || "cut-sheet"
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": sheetMime(name),
      "Content-Disposition": `attachment; filename="${name.replaceAll('"', "")}"`,
    },
  })
}
