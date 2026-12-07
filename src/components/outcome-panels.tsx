"use client"

import dynamic from "next/dynamic"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CutsTable } from "@/components/cuts-table"
import { FormBox } from "@/components/form-box"
import { markButchered, markDeceased, saveCutSheet, undoButcher, undoDeath } from "@/lib/actions"
import { formatDate } from "@/lib/dates"
import { deathCauseLabel, deathCausesFor, meatWord } from "@/lib/outcomes"
import type { ButcherCut, Species } from "@/lib/types"

const CutSheetFields = dynamic(() => import("@/components/cut-sheet-upload").then((mod) => mod.CutSheetFields), { ssr: false })

const field = "h-11 bg-card text-base md:text-base"

export function DeathPanel({
  id,
  name,
  species,
  status,
  statusDate,
  cause,
  detail,
  notes,
}: {
  id: number
  name: string
  species: Species
  status: string
  statusDate: string | null
  cause: string | null
  detail: string | null
  notes: string | null
}) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(cause || "unknown")
  if (status === "butchered") return null
  if (status === "deceased") {
    const label = cause === "other" && detail ? detail : deathCauseLabel(cause, species)
    return (
      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div>
          <h2 className="text-xl">Deceased</h2>
          <p className="mt-1 text-base">
            {statusDate ? formatDate(statusDate) : "Date not recorded"}
            {` · ${label}`}
          </p>
          {notes ? <p className="mt-2 text-base">{notes}</p> : null}
          <p className="mt-2 text-sm text-muted-foreground">{name} stays in the pedigree and history. Reminders skip deceased animals.</p>
        </div>
        <FormBox action={undoDeath} submitLabel="Undo death" variant="outline" confirmMessage={`Return ${name} to the active herd?`}>
          <input type="hidden" name="id" value={id} />
        </FormBox>
      </div>
    )
  }
  const causes = deathCausesFor(species)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" className="h-11 px-4" />}>Record a death</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record {name}’s death</DialogTitle>
          <DialogDescription>The date and cause stay on this page and in the deceased list. The pedigree is kept.</DialogDescription>
        </DialogHeader>
        <FormBox action={markDeceased} submitLabel="Save death" onDone={() => setOpen(false)}>
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-1.5">
            <Label htmlFor="death-date">Date of death</Label>
            <Input id="death-date" className={field} type="date" name="status_date" required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="death-cause">Cause</Label>
            <select
              id="death-cause"
              name="death_cause"
              className="h-11 rounded-lg border border-input bg-card px-3 text-base"
              value={picked}
              onChange={(event) => setPicked(event.target.value)}
            >
              {causes.map((item) => (
                <option key={item} value={item}>
                  {deathCauseLabel(item, species)}
                </option>
              ))}
            </select>
          </div>
          {picked === "other" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="death-other">Other cause</Label>
              <Input id="death-other" className={field} name="death_cause_detail" required placeholder="Type the cause" />
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="death-notes">Notes</Label>
            <Textarea id="death-notes" name="status_notes" rows={3} placeholder="Optional" />
          </div>
        </FormBox>
      </DialogContent>
    </Dialog>
  )
}

export function ButcherPanel({
  id,
  name,
  species,
  status,
  statusDate,
  butcherName,
  liveWeight,
  hangingWeight,
  meatLb,
  cuts,
  cost,
  notes,
  cutRows = [],
  sheetName = null,
}: {
  id: number
  name: string
  species: Species
  status: string
  statusDate: string | null
  butcherName: string | null
  liveWeight: string | null
  hangingWeight: string | null
  meatLb: number | null
  cuts: string | null
  cost: string | null
  notes: string | null
  cutRows?: ButcherCut[]
  sheetName?: string | null
}) {
  const [open, setOpen] = useState(false)
  if (status === "deceased") return null
  const meat = meatWord(species)
  if (status === "butchered") {
    return (
      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div>
          <h2 className="text-xl">Sent to butcher</h2>
          <p className="mt-1 text-base">
            {statusDate ? formatDate(statusDate) : "Date not recorded"}
            {butcherName ? ` · ${butcherName}` : ""}
          </p>
          <p className="mt-2 text-base">
            {meatLb !== null ? `${meatLb} lb of ${meat} back` : `No packaged ${meat} recorded yet`}
            {liveWeight ? ` · live ${liveWeight}` : ""}
            {hangingWeight ? ` · hanging ${hangingWeight}` : ""}
            {cost ? ` · processing ${cost}` : ""}
          </p>
          {cuts ? <p className="mt-2 text-base">{cuts}</p> : null}
          {notes ? <p className="mt-2 text-sm text-muted-foreground">{notes}</p> : null}
        </div>
        <CutsTable rows={cutRows} sheetName={sheetName} animalId={id} />
        <FormBox action={saveCutSheet} submitLabel="Save cut sheet">
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-1.5">
            <Label htmlFor={`meat-lb-${id}`}>Packaged {meat} (lb)</Label>
            <Input
              id={`meat-lb-${id}`}
              className={field}
              name="meat_lb"
              inputMode="decimal"
              defaultValue={meatLb ?? ""}
              placeholder="Total pounds back"
              onInput={(event) => {
                event.currentTarget.dataset.touched = "1"
              }}
            />
          </div>
          <CutSheetFields meatInputId={`meat-lb-${id}`} />
        </FormBox>
        <FormBox action={undoButcher} submitLabel="Undo butcher" variant="outline" confirmMessage={`Return ${name} to the active herd?`}>
          <input type="hidden" name="id" value={id} />
        </FormBox>
      </div>
    )
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" className="h-11 px-4" />}>Sent to butcher</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send {name} to the butcher</DialogTitle>
          <DialogDescription>
            {name} leaves the active herd. Packaged meat is counted as {meat}. If {name} is on the website, the listing is marked sold.
          </DialogDescription>
        </DialogHeader>
        <FormBox action={markButchered} submitLabel="Save butcher record" onDone={() => setOpen(false)}>
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-1.5">
            <Label htmlFor="butcher-date">Date sent</Label>
            <Input id="butcher-date" className={field} type="date" name="status_date" required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="butcher-name">Processor / butcher</Label>
            <Input id="butcher-name" className={field} name="butcher_name" placeholder="Optional" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="live-weight">Live weight</Label>
              <Input id="live-weight" className={field} name="live_weight" placeholder="Optional" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hanging-weight">Hanging weight</Label>
              <Input id="hanging-weight" className={field} name="hanging_weight" placeholder="Optional" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="meat-lb">Packaged {meat} (lb)</Label>
            <Input
              id="meat-lb"
              className={field}
              name="meat_lb"
              inputMode="decimal"
              placeholder="Total pounds back"
              onInput={(event) => {
                event.currentTarget.dataset.touched = "1"
              }}
            />
          </div>
          <CutSheetFields meatInputId="meat-lb" />
          <div className="grid gap-1.5">
            <Label htmlFor="meat-cuts">Cuts and notes</Label>
            <Textarea id="meat-cuts" name="meat_cuts" rows={3} placeholder="Optional breakdown" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="processing-cost">Processing cost</Label>
            <Input id="processing-cost" className={field} name="processing_cost" placeholder="Optional" />
          </div>
        </FormBox>
      </DialogContent>
    </Dialog>
  )
}
