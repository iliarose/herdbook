import { NextResponse } from "next/server"
import { exportHerdCsv, exportRecordsCsv } from "@/lib/transfer"

export const dynamic = "force-dynamic"

export function GET(request: Request) {
  const kind = new URL(request.url).searchParams.get("kind")
  const records = kind === "records"
  const body = records ? exportRecordsCsv() : exportHerdCsv()
  const filename = records ? "herd-records.csv" : "herd-animals.csv"
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  })
}
