"use client"

import { useState } from "react"
import { Choice } from "@/components/choice"
import { FormBox } from "@/components/form-box"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  deleteBreeding,
  deleteHeat,
  deleteHoof,
  deleteNote,
  deleteTreatment,
  deleteVaccine,
  saveBreeding,
  saveHeat,
  saveHoof,
  saveNote,
  saveTreatment,
  saveVaccine,
} from "@/lib/actions"
import { formatDate } from "@/lib/dates"
import { PARENT_LABELS } from "@/lib/species"
import type { Animal, Breeding, Heat, HerdNote, HoofTrim, SpeciesSetting, Treatment, Vaccine } from "@/lib/types"

const field = "h-11 bg-card text-base md:text-base"

export function AnimalRecords({
  animal,
  herd,
  treatments,
  vaccines,
  heats,
  breedings,
  hooves,
  notes,
  setting,
}: {
  animal: Animal
  herd: Animal[]
  treatments: Treatment[]
  vaccines: Vaccine[]
  heats: Heat[]
  breedings: Breeding[]
  hooves: HoofTrim[]
  notes: HerdNote[]
  setting: SpeciesSetting
}) {
  const sireLabel = PARENT_LABELS[animal.species].sire
  return (
    <div className="grid gap-8">
      <section className="grid gap-3" id="heats">
        <h2 className="text-xl">Heats and breeding</h2>
        <p className="text-sm text-muted-foreground">
          A blank cycle uses the {setting.cycle_days}-day {animal.species} default and saves that number on the heat. A blank gestation uses {setting.gestation_days} days.
        </p>
        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Log a heat</summary>
          <div className="mt-3">
            <FormBox action={saveHeat} submitLabel="Save heat">
              <input type="hidden" name="animal_id" value={animal.id} />
              <Input className={field} type="date" name="observed_on" required aria-label="Heat date" />
              <Input className={field} name="cycle_days" inputMode="numeric" placeholder={`${setting.cycle_days} day cycle`} aria-label="Cycle length in days" />
              <Textarea name="notes" rows={2} placeholder="Notes" />
            </FormBox>
          </div>
        </details>
        {heats.length === 0 ? <Empty>No heats logged.</Empty> : null}
        {heats.map((heat) => (
          <article key={heat.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{formatDate(heat.observed_on)}</p>
            <p className="text-sm text-muted-foreground">Cycle {heat.cycle_days} days{heat.notes ? ` · ${heat.notes}` : ""}</p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <FormBox action={saveHeat} submitLabel="Update heat">
                  <input type="hidden" name="animal_id" value={animal.id} />
                  <input type="hidden" name="record_id" value={heat.id} />
                  <Input className={field} type="date" name="observed_on" required defaultValue={heat.observed_on} aria-label="Heat date" />
                  <Input className={field} name="cycle_days" defaultValue={heat.cycle_days} aria-label="Cycle length in days" />
                  <Textarea name="notes" rows={2} defaultValue={heat.notes ?? ""} />
                </FormBox>
              </div>
            </details>
            <Remove action={deleteHeat} animalId={animal.id} recordId={heat.id} label="Remove heat" />
          </article>
        ))}

        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Log a breeding</summary>
          <div className="mt-3">
            <BreedingForm animal={animal} herd={herd} setting={setting} sireLabel={sireLabel} />
          </div>
        </details>
        {breedings.length === 0 ? <Empty>No breedings logged.</Empty> : null}
        {breedings.map((breeding) => (
          <article key={breeding.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{breeding.bred_on ? formatDate(breeding.bred_on) : "Breeding date not recorded"}</p>
            <p className="text-sm text-muted-foreground">
              {sireLabel}: {breeding.sire_name || "unknown"}
              {breeding.sire_animal_id ? "" : breeding.sire_name ? " (not linked)" : ""}
              {breeding.gestation_days ? ` · ${breeding.gestation_days}-day gestation` : ""}
              {breeding.outcome ? ` · ${breeding.outcome}` : ""}
              {breeding.actual_birth_date ? ` · born ${formatDate(breeding.actual_birth_date)}` : ""}
              {breeding.notes ? ` · ${breeding.notes}` : ""}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <BreedingForm animal={animal} herd={herd} setting={setting} sireLabel={sireLabel} breeding={breeding} />
              </div>
            </details>
            <Remove action={deleteBreeding} animalId={animal.id} recordId={breeding.id} label="Remove breeding" />
          </article>
        ))}
      </section>

      <section className="grid gap-3" id="medicine">
        <h2 className="text-xl">Supplements and medicines</h2>
        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Log a dose</summary>
          <div className="mt-3">
            <TreatmentForm animalId={animal.id} />
          </div>
        </details>
        {treatments.length === 0 ? <Empty>No doses logged.</Empty> : null}
        {treatments.map((row) => (
          <article key={row.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.name}</p>
            <p className="text-sm text-muted-foreground">
              {formatDate(row.given_on)}
              {row.dose ? ` · ${row.dose}` : ""}
              {row.route ? ` · ${row.route}` : ""}
              {row.withdrawal_date ? ` · withdrawal ${formatDate(row.withdrawal_date)}` : ""}
              {row.notes ? ` · ${row.notes}` : ""}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <TreatmentForm animalId={animal.id} treatment={row} />
              </div>
            </details>
            <Remove action={deleteTreatment} animalId={animal.id} recordId={row.id} label="Remove dose" />
          </article>
        ))}
      </section>

      <section className="grid gap-3" id="vaccines">
        <h2 className="text-xl">Vaccines</h2>
        {animal.no_vaccines ? (
          <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
            Marked as no vaccines. That flag is a decision, separate from this list.
          </p>
        ) : null}
        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Log a vaccine</summary>
          <div className="mt-3">
            <VaccineForm animalId={animal.id} />
          </div>
        </details>
        {vaccines.length === 0 ? <Empty>No vaccines logged.</Empty> : null}
        {vaccines.map((row) => (
          <article key={row.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.name}</p>
            <p className="text-sm text-muted-foreground">
              {formatDate(row.given_on)}
              {row.notes ? ` · ${row.notes}` : ""}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <VaccineForm animalId={animal.id} vaccine={row} />
              </div>
            </details>
            <Remove action={deleteVaccine} animalId={animal.id} recordId={row.id} label="Remove vaccine" />
          </article>
        ))}
      </section>

      <section className="grid gap-3" id="hooves">
        <h2 className="text-xl">Hoof trims</h2>
        <p className="text-sm text-muted-foreground">
          Leave the interval blank to use {setting.hoof_interval_days} days and save it on this trim. The next due date is the trim date plus that interval.
        </p>
        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Log a trim</summary>
          <div className="mt-3">
            <HoofForm animalId={animal.id} setting={setting} />
          </div>
        </details>
        {hooves.length === 0 ? <Empty>No hoof trims logged.</Empty> : null}
        {hooves.map((row) => (
          <article key={row.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{formatDate(row.trimmed_on)}</p>
            <p className="text-sm text-muted-foreground">
              Next due after {row.interval_days} days{row.notes ? ` · ${row.notes}` : ""}
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <HoofForm animalId={animal.id} setting={setting} hoof={row} />
              </div>
            </details>
            <Remove action={deleteHoof} animalId={animal.id} recordId={row.id} label="Remove trim" />
          </article>
        ))}
      </section>

      <section className="grid gap-3" id="notes">
        <h2 className="text-xl">Year notes</h2>
        <p className="text-sm text-muted-foreground">Use this for a year with no calf, or anything that isn’t a dose or a breeding.</p>
        <details className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <summary className="cursor-pointer text-base font-medium">Add a note</summary>
          <div className="mt-3">
            <NoteForm animalId={animal.id} />
          </div>
        </details>
        {notes.length === 0 ? <Empty>No year notes.</Empty> : null}
        {notes.map((row) => (
          <article key={row.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.year ?? "No year"}</p>
            <p className="text-sm">{row.note}</p>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-primary">Edit</summary>
              <div className="mt-2">
                <NoteForm animalId={animal.id} note={row} />
              </div>
            </details>
            <Remove action={deleteNote} animalId={animal.id} recordId={row.id} label="Remove note" />
          </article>
        ))}
      </section>
    </div>
  )
}

function TreatmentForm({ animalId, treatment }: { animalId: number; treatment?: Treatment }) {
  return (
    <FormBox action={saveTreatment} submitLabel={treatment ? "Update dose" : "Save dose"}>
      <input type="hidden" name="animal_id" value={animalId} />
      {treatment ? <input type="hidden" name="record_id" value={treatment.id} /> : null}
      <Input className={field} name="name" required defaultValue={treatment?.name ?? ""} placeholder="Name" aria-label="Medicine name" />
      <Input className={field} name="dose" defaultValue={treatment?.dose ?? ""} placeholder="Dose" aria-label="Dose" />
      <Input className={field} type="date" name="given_on" required defaultValue={treatment?.given_on ?? ""} aria-label="Date given" />
      <Input className={field} name="route" defaultValue={treatment?.route ?? ""} placeholder="Route — oral, SQ, pour-on" aria-label="Route" />
      <Input className={field} type="date" name="withdrawal_date" defaultValue={treatment?.withdrawal_date ?? ""} aria-label="Withdrawal date" />
      <Textarea name="notes" rows={2} defaultValue={treatment?.notes ?? ""} placeholder="Notes" />
    </FormBox>
  )
}

function VaccineForm({ animalId, vaccine }: { animalId: number; vaccine?: Vaccine }) {
  return (
    <FormBox action={saveVaccine} submitLabel={vaccine ? "Update vaccine" : "Save vaccine"}>
      <input type="hidden" name="animal_id" value={animalId} />
      {vaccine ? <input type="hidden" name="record_id" value={vaccine.id} /> : null}
      <Input className={field} name="name" required defaultValue={vaccine?.name ?? ""} placeholder="Vaccine" aria-label="Vaccine name" />
      <Input className={field} type="date" name="given_on" required defaultValue={vaccine?.given_on ?? ""} aria-label="Date given" />
      <Textarea name="notes" rows={2} defaultValue={vaccine?.notes ?? ""} placeholder="Notes" />
    </FormBox>
  )
}

function HoofForm({ animalId, setting, hoof }: { animalId: number; setting: SpeciesSetting; hoof?: HoofTrim }) {
  return (
    <FormBox action={saveHoof} submitLabel={hoof ? "Update trim" : "Save trim"}>
      <input type="hidden" name="animal_id" value={animalId} />
      {hoof ? <input type="hidden" name="record_id" value={hoof.id} /> : null}
      <Input className={field} type="date" name="trimmed_on" required defaultValue={hoof?.trimmed_on ?? ""} aria-label="Trim date" />
      <Input className={field} name="interval_days" inputMode="numeric" defaultValue={hoof?.interval_days ?? ""} placeholder={`${setting.hoof_interval_days} days until the next trim`} aria-label="Days until next trim" />
      <Textarea name="notes" rows={2} defaultValue={hoof?.notes ?? ""} placeholder="Notes" />
    </FormBox>
  )
}

function NoteForm({ animalId, note }: { animalId: number; note?: HerdNote }) {
  return (
    <FormBox action={saveNote} submitLabel={note ? "Update note" : "Save note"}>
      <input type="hidden" name="animal_id" value={animalId} />
      {note ? <input type="hidden" name="record_id" value={note.id} /> : null}
      <Input className={field} name="year" inputMode="numeric" defaultValue={note?.year ?? ""} placeholder="Year" aria-label="Year" />
      <Textarea name="note" required rows={3} defaultValue={note?.note ?? ""} placeholder="No calf this year" />
    </FormBox>
  )
}

function BreedingForm({
  animal,
  herd,
  setting,
  sireLabel,
  breeding,
}: {
  animal: Animal
  herd: Animal[]
  setting: SpeciesSetting
  sireLabel: string
  breeding?: Breeding
}) {
  const options = [
    { value: "none", label: "Not in the herd" },
    ...herd
      .filter((member) => member.id !== animal.id && member.species === animal.species)
      .map((member) => ({ value: String(member.id), label: member.name })),
  ]
  const [sireId, setSireId] = useState(breeding?.sire_animal_id ? String(breeding.sire_animal_id) : "none")
  return (
    <FormBox action={saveBreeding} submitLabel={breeding ? "Update breeding" : "Save breeding"}>
      <input type="hidden" name="animal_id" value={animal.id} />
      {breeding ? <input type="hidden" name="record_id" value={breeding.id} /> : null}
      <Input className={field} type="date" name="bred_on" defaultValue={breeding?.bred_on ?? ""} aria-label="Date bred" />
      <label className="grid gap-1.5 text-sm">
        {sireLabel} in the herd
        <Choice name="sire_animal_id" value={sireId} onValueChange={setSireId} options={options} />
      </label>
      <Input className={field} name="sire_name" defaultValue={breeding?.sire_animal_id ? "" : breeding?.sire_name ?? ""} placeholder={`${sireLabel} if not listed`} aria-label="Outside sire" />
      <Input className={field} name="gestation_days" inputMode="numeric" defaultValue={breeding?.gestation_days ?? ""} placeholder={`${setting.gestation_days} days gestation`} aria-label="Gestation days" />
      <Input className={field} name="outcome" defaultValue={breeding?.outcome ?? ""} placeholder="Outcome — gave birth, did not settle" aria-label="Outcome" />
      <Input className={field} type="date" name="actual_birth_date" defaultValue={breeding?.actual_birth_date ?? ""} aria-label="Actual birth date" />
      <Textarea name="notes" rows={2} defaultValue={breeding?.notes ?? ""} placeholder="Notes" />
    </FormBox>
  )
}

function Remove({
  action,
  animalId,
  recordId,
  label,
}: {
  action: (form: FormData) => Promise<{ error: string } | { ok: true; href?: string; message?: string }>
  animalId: number
  recordId: number
  label: string
}) {
  return (
    <div className="mt-2">
      <FormBox action={action} submitLabel={label} variant="outline" confirmMessage={`${label}?`}>
        <input type="hidden" name="animal_id" value={animalId} />
        <input type="hidden" name="record_id" value={recordId} />
      </FormBox>
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}
