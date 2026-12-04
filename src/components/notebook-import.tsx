"use client"

import { useMemo, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { FormBox } from "@/components/form-box"
import { importNotebookAction } from "@/lib/actions"
import { formatDate } from "@/lib/dates"
import { parseNotebook } from "@/lib/notebook"

const placeholder = `2021
Sugar, Teddy, , Sept 19, 2021,
Melody, -, , ,`

export function NotebookImport() {
  const [text, setText] = useState("")
  const [addSires, setAddSires] = useState(false)
  const preview = useMemo(() => parseNotebook(text), [text])

  return (
    <div className="grid gap-3">
      <FormBox action={importNotebookAction} submitLabel="Add these rows to the book">
        <Textarea
          name="notebook"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={8}
          placeholder={placeholder}
          aria-label="Calving notebook text"
        />
        <input type="hidden" name="add_sires" value={addSires ? "1" : "0"} />
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={addSires} onCheckedChange={(checked) => setAddSires(checked === true)} />
          <span>Also add unknown sires to the herd as bulls. Leave this off for outside bulls — they stay as typed names.</span>
        </label>
      </FormBox>
      {text.trim() ? (
        <div className="grid gap-2 text-sm">
          <p className="font-medium">
            {preview.rows.length} row{preview.rows.length === 1 ? "" : "s"} ready
            {preview.errors.length ? ` · ${preview.errors.length} line${preview.errors.length === 1 ? "" : "s"} skipped` : ""}
          </p>
          {preview.errors.map((error) => (
            <p key={error} className="text-destructive">
              {error}
            </p>
          ))}
          <ul className="grid gap-2">
            {preview.rows.map((row) => (
              <li key={`${row.line}-${row.dam}-${row.calf}`} className="rounded-lg bg-muted/70 px-3 py-2">
                {row.kind === "no-calf" ? (
                  <span>
                    {row.year ?? "Year unknown"}: {row.dam} had no calf. Saved as a note, not an animal.
                  </span>
                ) : (
                  <span>
                    {row.year ?? "Year unknown"}: {row.dam} → {row.calf}
                    {row.sire ? ` · sire ${row.sire}` : ""}
                    {row.birthDate ? ` · ${formatDate(row.birthDate)}` : ""}
                    {row.heightIn !== null ? ` · ${row.heightIn} in at birth` : ""}
                  </span>
                )}
                {row.warnings.length ? <span className="mt-1 block text-muted-foreground">{row.warnings.join(" ")}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          One year on its own line, then dam, calf, sire, birth date, and height in inches. A calf of - means no calf that year. Cocoa, coco, and cinnamon are merged into Cocoa Puff and Cinnamon Cocoa Puff.
        </p>
      )}
    </div>
  )
}
