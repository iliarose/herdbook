import { NextResponse } from "next/server"
import { currentSession } from "@/lib/auth"
import { exportHerdCsv, exportRecordsCsv } from "@/lib/transfer"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  if (!(await currentSession())) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  const kind = new URL(request.url).searchParams.get("kind")
  const records = kind === "records"
  const body = records ? await exportRecordsCsv() : await exportHerdCsv()
  const filename = records ? "herd-records.csv" : "herd-animals.csv"
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  })
}
