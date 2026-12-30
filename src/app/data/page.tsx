import Link from "next/link"
import { NotebookImport } from "@/components/notebook-import"
import { FormBox } from "@/components/form-box"
import { Textarea } from "@/components/ui/textarea"
import { importCsvAction } from "@/lib/actions"
import { requireUser } from "@/lib/auth"

export default async function DataPage() {
  const session = await requireUser()
  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl">Data</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          The herd lives in a SQLite file on this machine. Export a CSV before you move the app, and again whenever you want a spreadsheet copy.
        </p>
      </div>

      <section className="grid gap-3">
        <h2 className="text-xl">Export</h2>
        <a href="/api/export?kind=animals" className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
          Download animals
        </a>
        <a href="/api/export?kind=records" className="inline-flex h-11 items-center justify-center rounded-lg bg-secondary px-4 text-sm font-medium text-secondary-foreground">
          Download records
        </a>
        <p className="text-sm text-muted-foreground">
          Animals include parents by name. Records include medicines, vaccines, heats, breedings, hoof trims, and year notes. Importing the same file again updates animals and skips duplicate records.
        </p>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl">Import CSV</h2>
        <FormBox action={importCsvAction} submitLabel="Import CSV">
          <input name="file" type="file" accept=".csv,text/csv" className="text-sm" aria-label="CSV file" />
          <Textarea name="csv" rows={6} placeholder="Or paste CSV here. The first row is the header, and record_type is animal, treatment, vaccine, heat, breeding, hoof, or note." />
        </FormBox>
        <p className="text-sm text-muted-foreground">
          A blank cell clears that field on an animal. Dates are YYYY-MM-DD. Parents are matched by name and species. If two animals share a name, the row is skipped instead of guessed.
        </p>
      </section>

      {session.role === "owner" ? (
        <section className="grid gap-3">
          <h2 className="text-xl">Paste a calving page</h2>
          <NotebookImport />
          <p className="text-sm">
            <Link href="/notebook" className="text-primary underline-offset-4 hover:underline">
              Notebook notes
            </Link>{" "}
            list every merge already applied.
          </p>
        </section>
      ) : null}
    </div>
  )
}
