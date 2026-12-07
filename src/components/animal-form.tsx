"use client"

import { useMemo, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Choice } from "@/components/choice"
import { FormBox } from "@/components/form-box"
import { saveAnimal } from "@/lib/actions"
import { ASSOCIATIONS, BREEDS, associationsFor } from "@/lib/breeds"
import { PARENT_LABELS, SPECIES_LABEL, halterLabel, polledLabel, sexLabel, speciesLabel, statusLabel } from "@/lib/species"
import type { A2Status, Animal, HalterStatus, PolledStatus, Sex, Species, Status } from "@/lib/types"

const field = "h-11 bg-card text-base md:text-base"

const speciesOptions = (["cattle", "sheep", "goat", "pig", "horse"] as Species[]).map((value) => ({
  value,
  label: SPECIES_LABEL[value],
}))
const sexOptions = (["female", "male", "unknown"] as Sex[]).map((value) => ({ value, label: sexLabel(value) }))
const statusOptions = (["active", "sold", "butchered", "deceased"] as Status[]).map((value) => ({ value, label: statusLabel(value) }))
const halterOptions = (["not_started", "in_progress", "done"] as HalterStatus[]).map((value) => ({
  value,
  label: halterLabel(value),
}))
const a2Options = [
  { value: "blank", label: "Not recorded" },
  { value: "A2/A2", label: "A2/A2" },
  { value: "A1/A2", label: "A1/A2" },
  { value: "A1/A1", label: "A1/A1" },
  { value: "untested", label: "Untested" },
]
const polledOptions = [
  { value: "blank", label: "Not recorded" },
  { value: "PP", label: polledLabel("PP") },
  { value: "Pp", label: polledLabel("Pp") },
  { value: "pp", label: polledLabel("pp") },
  { value: "untested", label: "Untested" },
]

export function AnimalForm({
  animal,
  herd,
  halterEnabled = false,
}: {
  animal?: Animal
  herd: Animal[]
  halterEnabled?: boolean
}) {
  const [species, setSpecies] = useState<Species>(animal?.species ?? "cattle")
  const [sex, setSex] = useState<Sex>(animal?.sex ?? "unknown")
  const [status, setStatus] = useState<Status>(animal?.status ?? "active")
  const [halter, setHalter] = useState<HalterStatus>(animal?.halter_status ?? "not_started")
  const [a2, setA2] = useState<string>(animal?.a2_status ?? "blank")
  const [polled, setPolled] = useState<string>(animal?.polled_status ?? "blank")
  const [sireId, setSireId] = useState(animal?.sire_animal_id ? String(animal.sire_animal_id) : "none")
  const [damId, setDamId] = useState(animal?.dam_animal_id ? String(animal.dam_animal_id) : "none")
  const [noVaccines, setNoVaccines] = useState(animal?.no_vaccines === 1)
  const [showAll, setShowAll] = useState(false)
  const breedList = BREEDS[species]
  const startingBreed = animal?.breed ?? ""
  const [breedPick, setBreedPick] = useState(startingBreed && breedList.includes(startingBreed) ? startingBreed : startingBreed ? "other" : "none")
  const [breedOther, setBreedOther] = useState(startingBreed && !breedList.includes(startingBreed) ? startingBreed : "")
  const breedValue = breedPick === "other" ? breedOther : breedPick === "none" ? "" : breedPick
  const associationList = associationsFor(species, breedValue || null)
  const startingAssociation = animal?.association ?? ""
  const [associationPick, setAssociationPick] = useState(
    startingAssociation && ASSOCIATIONS[animal?.species ?? "cattle"].includes(startingAssociation) ? startingAssociation : startingAssociation ? "other" : "none",
  )
  const [associationOther, setAssociationOther] = useState(
    startingAssociation && !ASSOCIATIONS[animal?.species ?? "cattle"].includes(startingAssociation) ? startingAssociation : "",
  )
  const associationValue = associationPick === "other" ? associationOther : associationPick === "none" ? "" : associationPick
  const [registered, setRegistered] = useState(animal?.registered === 1 ? "1" : animal?.registered === 0 ? "0" : "blank")
  const labels = PARENT_LABELS[species]

  function changeSpecies(next: Species) {
    setSpecies(next)
    if (breedPick !== "other" && breedPick !== "none" && !BREEDS[next].includes(breedPick)) {
      setBreedOther(breedPick)
      setBreedPick("other")
    }
    if (associationPick !== "other" && associationPick !== "none" && !ASSOCIATIONS[next].includes(associationPick)) {
      setAssociationOther(associationPick)
      setAssociationPick("other")
    }
  }

  const optionsFor = useMemo(() => {
    return (selected: string) => {
      const options = [{ value: "none", label: "Not in the herd" }]
      for (const member of herd) {
        if (animal && member.id === animal.id) continue
        if (!showAll && member.species !== species && String(member.id) !== selected) continue
        options.push({
          value: String(member.id),
          label: `${member.name} · ${sexLabel(member.sex)} · ${speciesLabel(member.species)}`,
        })
      }
      return options
    }
  }, [animal, herd, showAll, species])

  return (
    <FormBox action={saveAnimal} submitLabel={animal ? "Save changes" : "Add to the herd"}>
      {animal ? <input type="hidden" name="id" value={animal.id} /> : null}
      <input type="hidden" name="a2_status" value={a2 === "blank" ? "" : a2} />
      <input type="hidden" name="polled_status" value={polled === "blank" ? "" : polled} />
      <input type="hidden" name="no_vaccines" value={noVaccines ? "1" : "0"} />

      <Field label="Name">
        <Input className={field} name="name" required defaultValue={animal?.name ?? ""} placeholder="Rainy" />
      </Field>
      <Field label="Tag or ID" hint="Ear tag, tattoo, or whatever you already use. Leave blank if she doesn’t have one.">
        <Input className={field} name="tag" defaultValue={animal?.tag ?? ""} />
      </Field>
      <Field label="Species">
        <Choice name="species" value={species} onValueChange={(value) => changeSpecies(value as Species)} options={speciesOptions} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Sex">
          <Choice name="sex" value={sex} onValueChange={(value) => setSex(value as Sex)} options={sexOptions} />
        </Field>
        <Field label="Status">
          <Choice name="status" value={status} onValueChange={(value) => setStatus(value as Status)} options={statusOptions} />
        </Field>
      </div>
      {status !== "active" ? (
        <>
          <Field label={status === "sold" ? "Date sold" : status === "butchered" ? "Date sent" : "Date died"} hint="Leave blank if you only know the year. Put the year in the note.">
            <Input className={field} type="date" name="status_date" defaultValue={animal?.status_date ?? ""} />
          </Field>
          <Field label="Status note">
            <Textarea name="status_notes" defaultValue={animal?.status_notes ?? ""} rows={2} />
          </Field>
          {status === "sold" ? (
            <>
              <Field label="Buyer">
                <Input className={field} name="buyer" defaultValue={animal?.buyer ?? ""} placeholder="Optional" />
              </Field>
              <Field label="Price">
                <Input className={field} name="sale_price" defaultValue={animal?.sale_price ?? ""} placeholder="Optional" />
              </Field>
            </>
          ) : null}
        </>
      ) : null}
      <input type="hidden" name="breed" value={breedValue} />
      <input type="hidden" name="association" value={associationValue} />
      <input type="hidden" name="registered" value={registered === "blank" ? "" : registered} />
      <Field label="Breed" hint={breedValue === "Mini Jersey" ? "Mini Jersey associations are listed first under Association." : undefined}>
        <Choice
          name="breed_pick"
          value={breedPick}
          onValueChange={setBreedPick}
          options={[
            { value: "none", label: "Not recorded" },
            ...breedList.map((item) => ({ value: item, label: item })),
            { value: "other", label: "Other" },
          ]}
        />
      </Field>
      {breedPick === "other" ? (
        <Field label="Breed name">
          <Input className={field} value={breedOther} onChange={(event) => setBreedOther(event.target.value)} placeholder="Type the breed" />
        </Field>
      ) : null}
      <Field label="Registered">
        <Choice
          name="registered_pick"
          value={registered}
          onValueChange={setRegistered}
          options={[
            { value: "blank", label: "Not recorded" },
            { value: "1", label: "Yes" },
            { value: "0", label: "No" },
          ]}
        />
      </Field>
      <Field label="Association">
        <Choice
          name="association_pick"
          value={associationList.includes(associationPick) ? associationPick : associationPick}
          onValueChange={setAssociationPick}
          options={[
            { value: "none", label: "Not recorded" },
            ...associationList.map((item) => ({ value: item, label: item })),
            { value: "other", label: "Other" },
          ]}
        />
      </Field>
      {associationPick === "other" ? (
        <Field label="Association name">
          <Input className={field} value={associationOther} onChange={(event) => setAssociationOther(event.target.value)} placeholder="Type the association" />
        </Field>
      ) : null}
      <Field label="Registration number">
        <Input className={field} name="registration_number" defaultValue={animal?.registration_number ?? ""} />
      </Field>
      <Field label="Birth date">
        <Input className={field} type="date" name="birth_date" defaultValue={animal?.birth_date ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Birth height (inches)" hint="Her cow book records height at birth, not weight.">
          <Input className={field} name="birth_height_in" inputMode="decimal" defaultValue={animal?.birth_height_in ?? ""} />
        </Field>
        <Field label="Birth weight or other size">
          <Input className={field} name="birth_weight" defaultValue={animal?.birth_weight ?? ""} placeholder="62 lb" />
        </Field>
      </div>
      <Field label="Current height (inches)" hint="Separate from birth height. The notebook’s height list is a current measurement.">
        <Input className={field} name="current_height_in" inputMode="decimal" defaultValue={animal?.current_height_in ?? ""} />
      </Field>
      <Field label="Color and markings">
        <Textarea name="color_notes" defaultValue={animal?.color_notes ?? ""} rows={2} />
      </Field>

      <div className="rounded-xl bg-muted/60 p-3">
        <p className="font-heading text-lg">Parents</p>
        <p className="mt-1 text-sm text-muted-foreground">
          For {speciesLabel(species).toLowerCase()} these are the {labels.sire.toLowerCase()} and the {labels.dam.toLowerCase()}. Pick someone in the herd, or type a name that isn’t.
          {species === "cattle" ? " An outside bull can stay as text, such as Rocking Robins, Jackman, or charis." : ""}
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <Checkbox checked={showAll} onCheckedChange={(checked) => setShowAll(checked === true)} />
          Show other species in the lists
        </label>
        <div className="mt-3 grid gap-3">
          <Field label={`${labels.sire} in the herd`}>
            <Choice name="sire_animal_id" value={sireId} onValueChange={setSireId} options={optionsFor(sireId)} />
          </Field>
          <Field label={`${labels.sire} if not listed`}>
            <Input className={field} name="sire_name" defaultValue={animal?.sire_animal_id ? "" : animal?.sire_name ?? ""} placeholder="Name not in the herd" />
          </Field>
          <Field label={`${labels.dam} in the herd`}>
            <Choice name="dam_animal_id" value={damId} onValueChange={setDamId} options={optionsFor(damId)} />
          </Field>
          <Field label={`${labels.dam} if not listed`}>
            <Input className={field} name="dam_name" defaultValue={animal?.dam_animal_id ? "" : animal?.dam_name ?? ""} />
          </Field>
        </div>
      </div>

      {species === "cattle" ? (
        <div className="grid gap-3">
          <Field label="A2 status">
            <Choice name="a2_choice" value={a2} onValueChange={(value) => setA2(value as A2Status | "blank")} options={a2Options} />
          </Field>
          <Field label="Polled status">
            <Choice name="polled_choice" value={polled} onValueChange={(value) => setPolled(value as PolledStatus | "blank")} options={polledOptions} />
          </Field>
        </div>
      ) : null}

      {halterEnabled && sex === "female" ? (
        <>
          <Field label="Halter training">
            <Choice name="halter_status" value={halter} onValueChange={(value) => setHalter(value as HalterStatus)} options={halterOptions} />
          </Field>
          <Field label="Start halter training at this age (days)" hint="Leave blank to use the species default from Defaults. Males and unknown sex are not tracked.">
            <Input className={field} name="halter_age_days" inputMode="numeric" defaultValue={animal?.halter_age_days ?? ""} />
          </Field>
        </>
      ) : null}
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={noVaccines} onCheckedChange={(checked) => setNoVaccines(checked === true)} />
        No vaccines — this is a recorded decision, not just an empty list
      </label>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={animal?.notes ?? ""} rows={4} />
      </Field>
    </FormBox>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
