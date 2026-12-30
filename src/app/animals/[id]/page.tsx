import Link from "next/link"
import { notFound } from "next/navigation"
import { AnimalRecords } from "@/components/animal-records"
import { ButcherPanel, DeathPanel } from "@/components/outcome-panels"
import { SalePanel } from "@/components/sale-panel"
import { WebsitePanel } from "@/components/website-panel"
import { requireUser } from "@/lib/auth"
import { getAnimalWeb } from "@/lib/mmf-sync"
import {
  halterEnabled,
  getAnimal,
  listAnimals,
  listBreedings,
  listHeats,
  listHooves,
  listButcherCuts,
  listNotes,
  listSettings,
  listTreatments,
  listVaccines,
  settingFor,
  getDb,
} from "@/lib/db"
import { buildAgenda } from "@/lib/due"
import { formatDate, relativeDay, todayISO } from "@/lib/dates"
import { deathCauseLabel, meatWord } from "@/lib/outcomes"
import { PARENT_LABELS, SPECIES_TONE, halterLabel, polledLabel, sexLabel, speciesLabel, statusLabel } from "@/lib/species"
import type { Animal } from "@/lib/types"

export default async function AnimalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const animal = await getAnimal(Number(id))
  if (!animal) notFound()
  const herd = await listAnimals()
  const today = todayISO()
  const heats = await listHeats(animal.id)
  const breedings = await listBreedings(animal.id)
  const hooves = await listHooves(animal.id)
  const treatments = await listTreatments(animal.id)
  const vaccines = await listVaccines(animal.id)
  const notes = await listNotes(animal.id)
  const setting = await settingFor(animal.species)
  const agenda = buildAgenda({
    animals: [animal],
    heats,
    breedings,
    hooves,
    treatments,
    settings: await listSettings(),
    today,
    halterEnabled: await halterEnabled() && animal.sex === "female",
  })
  const forecast = [...agenda.overdue, ...agenda.upcoming]
  const labels = PARENT_LABELS[animal.species]
  const offspring = herd.filter((member) => member.id !== animal.id && isOffspring(member, animal))

  return (
    <div className="grid gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${SPECIES_TONE[animal.species]}`}>
            {speciesLabel(animal.species)}
          </p>
          <h1 className="mt-2 text-4xl">{animal.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {sexLabel(animal.sex)}
            {animal.breed ? ` · ${animal.breed}` : ""}
            {animal.tag ? ` · tag ${animal.tag}` : ""}
            {` · ${statusLabel(animal.status)}`}
          </p>
        </div>
        <Link href={`/animals/${animal.id}/edit`} className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
          Edit
        </Link>
      </div>

      {animal.status === "deceased" ? (
        <p className="rounded-xl bg-muted px-4 py-3 text-base">
          Died {animal.status_date ? formatDate(animal.status_date) : "on an unrecorded date"}
          {" · "}
          {animal.death_cause === "other" && animal.death_cause_detail
            ? animal.death_cause_detail
            : deathCauseLabel(animal.death_cause, animal.species)}
          {animal.status_notes ? ` — ${animal.status_notes}` : ""}
        </p>
      ) : null}
      {animal.status === "sold" ? (
        <p className="rounded-xl bg-muted px-4 py-3 text-base">
          Sold {animal.status_date ? formatDate(animal.status_date) : "on an unrecorded date"}
          {animal.status_notes ? ` — ${animal.status_notes}` : ""}
        </p>
      ) : null}
      {animal.status === "butchered" ? (
        <p className="rounded-xl bg-muted px-4 py-3 text-base">
          Sent to the butcher {animal.status_date ? formatDate(animal.status_date) : "on an unrecorded date"}
          {animal.meat_lb !== null ? ` · ${animal.meat_lb} lb ${meatWord(animal.species)}` : ""}
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <Fact label="Born" value={animal.birth_date ? formatDate(animal.birth_date) : "Unknown"} />
        <Fact label="Birth height" value={animal.birth_height_in !== null ? `${animal.birth_height_in} in` : "Not recorded"} />
        <Fact label="Birth size" value={animal.birth_weight || "Not recorded"} />
        <Fact label="Current height" value={animal.current_height_in !== null ? `${animal.current_height_in} in` : "Not recorded"} />
        <Fact label="Breed" value={animal.breed || "Not recorded"} />
        <Fact label="Registered" value={animal.registered === 1 ? "Yes" : animal.registered === 0 ? "No" : "Not recorded"} />
        <Fact label="Association" value={animal.association || "Not recorded"} />
        <Fact label="Registration number" value={animal.registration_number || "Not recorded"} />
        <Fact label="Color" value={animal.color_notes || "Not recorded"} />
        {await halterEnabled() && animal.sex === "female" ? <Fact label="Halter" value={halterLabel(animal.halter_status)} /> : null}
      </dl>

      {(await requireUser()).role === "owner" && (await getAnimalWeb(await getDb(), animal.id)) ? <WebsitePanel animal={(await getAnimalWeb(await getDb(), animal.id))!} /> : null}

      <SalePanel
        id={animal.id}
        name={animal.name}
        status={animal.status}
        statusDate={animal.status_date}
        buyer={animal.buyer}
        price={animal.sale_price}
        notes={animal.status_notes}
      />
      <DeathPanel
        id={animal.id}
        name={animal.name}
        species={animal.species}
        status={animal.status}
        statusDate={animal.status_date}
        cause={animal.death_cause}
        detail={animal.death_cause_detail}
        notes={animal.status_notes}
      />
      <ButcherPanel
        id={animal.id}
        name={animal.name}
        species={animal.species}
        status={animal.status}
        statusDate={animal.status_date}
        butcherName={animal.butcher_name}
        liveWeight={animal.live_weight}
        hangingWeight={animal.hanging_weight}
        meatLb={animal.meat_lb}
        cuts={animal.meat_cuts}
        cost={animal.processing_cost}
        notes={animal.status_notes}
        cutRows={await listButcherCuts(animal.id)}
        sheetName={animal.cut_sheet_name}
      />

      {forecast.length ? (
        <ul className="grid gap-2">
          {forecast.map((item) => (
            <li key={`${item.kind}-${item.date}-${item.title}`} className="rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-foreground/10">
              <span className={item.days < 0 ? "text-destructive" : ""}>{relativeDay(item.date, today)}</span>
              {" · "}
              {item.title} · {formatDate(item.date)}
            </li>
          ))}
        </ul>
      ) : null}

      <section className="grid gap-2">
        <h2 className="text-xl">Parentage</h2>
        <ParentLine label={labels.sire} linkedId={animal.sire_animal_id} written={animal.sire_name} herd={herd} />
        <ParentLine label={labels.dam} linkedId={animal.dam_animal_id} written={animal.dam_name} herd={herd} />
      </section>

      {animal.species === "cattle" ? (
        <section className="grid gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-xl">Genetics</h2>
          <p className="text-sm">A2: {animal.a2_status ?? "Not recorded"}</p>
          <p className="text-sm">Polled: {animal.polled_status ? polledLabel(animal.polled_status) : "Not recorded"}</p>
        </section>
      ) : null}

      <section className="grid gap-2">
        <h2 className="text-xl">Offspring</h2>
        {offspring.length === 0 ? <p className="text-sm text-muted-foreground">No offspring linked yet.</p> : null}
        <ul className="grid gap-2">
          {offspring.map((child) => {
            const byLink = child.dam_animal_id === animal.id || child.sire_animal_id === animal.id
            return (
              <li key={child.id}>
                <Link href={`/animals/${child.id}`} className="block rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                  <p className="font-medium">{child.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {child.birth_date ? formatDate(child.birth_date) : "Birth date unknown"}
                    {child.birth_height_in !== null ? ` · ${child.birth_height_in} in at birth` : ""}
                    {byLink ? "" : " · name match, not linked"}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      {animal.notes ? (
        <section>
          <h2 className="text-xl">Notes</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{animal.notes}</p>
        </section>
      ) : null}

      <AnimalRecords
        animal={animal}
        herd={herd}
        treatments={treatments}
        vaccines={vaccines}
        heats={heats}
        breedings={breedings}
        hooves={hooves}
        notes={notes}
        setting={setting}
      />
    </div>
  )
}

function isOffspring(member: Animal, parent: Animal) {
  if (member.dam_animal_id === parent.id || member.sire_animal_id === parent.id) return true
  const name = parent.name.toLowerCase()
  if (member.dam_animal_id == null && member.dam_name?.toLowerCase() === name) return true
  if (member.sire_animal_id == null && member.sire_name?.toLowerCase() === name) return true
  return false
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 text-sm">{value}</dd>
    </div>
  )
}

function ParentLine({
  label,
  linkedId,
  written,
  herd,
}: {
  label: string
  linkedId: number | null
  written: string | null
  herd: Animal[]
}) {
  const linked = linkedId ? herd.find((animal) => animal.id === linkedId) : undefined
  if (linked) {
    return (
      <p className="text-sm">
        {label}:{" "}
        <Link href={`/animals/${linked.id}`} className="text-primary underline-offset-4 hover:underline">
          {linked.name}
        </Link>
      </p>
    )
  }
  if (written) {
    return (
      <p className="text-sm">
        {label}: {written} <span className="text-muted-foreground">(not in the herd)</span>
      </p>
    )
  }
  return <p className="text-sm text-muted-foreground">{label}: unknown</p>
}
