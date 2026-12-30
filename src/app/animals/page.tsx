import Link from "next/link"
import { Suspense } from "react"
import { HerdFilters } from "@/components/herd-filters"
import { HerdImport } from "@/components/herd-import-loader"
import { listAnimals } from "@/lib/db"
import { formatDate } from "@/lib/dates"
import { deathCauseLabel, meatWord } from "@/lib/outcomes"
import { SPECIES_TONE, sexLabel, speciesLabel, statusLabel } from "@/lib/species"
import { isSpecies, isStatus } from "@/lib/species"
import type { Animal } from "@/lib/types"

export default async function HerdPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; species?: string; status?: string; breed?: string; registered?: string }>
}) {
  const params = await searchParams
  const q = (params.q ?? "").trim().toLowerCase()
  const species = params.species && isSpecies(params.species) ? params.species : null
  const status = params.status === "all" ? null : params.status && isStatus(params.status) ? params.status : "active"
  const breed = params.breed?.trim() || null
  const registered = params.registered === "yes" ? 1 : params.registered === "no" ? 0 : null
  const all = await listAnimals()
  const animals = all.filter((animal) => {
    if (species && animal.species !== species) return false
    if (status && animal.status !== status) return false
    if (breed && animal.breed !== breed) return false
    if (registered !== null && animal.registered !== registered) return false
    if (!q) return true
    const haystack = [animal.name, animal.tag, animal.breed, animal.association, animal.registration_number, animal.color_notes, animal.notes, animal.sire_name, animal.dam_name, animal.buyer]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
    return haystack.includes(q)
  })

  return (
    <div className="grid gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Herd</h1>
          <p className="text-sm text-muted-foreground">
            {animals.length} showing · {all.filter((animal) => animal.status === "active").length} active · {all.length} in the book
          </p>
        </div>
        <Link href="/animals/new" className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
          Add
        </Link>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading filters…</p>}>
        <HerdFilters />
      </Suspense>
      {all.length === 0 ? (
        <section className="grid gap-3 rounded-xl bg-card px-4 py-6 ring-1 ring-foreground/10">
          <h2 className="text-2xl">Your book is empty</h2>
          <p className="text-sm text-muted-foreground">Start with one animal, or bring in a spreadsheet. This book is only yours.</p>
          <Link href="/animals/new" className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            Add your first animal
          </Link>
        </section>
      ) : animals.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
          {status === "active"
            ? "No active animals match. Sold, butchered, and deceased animals stay in the book — change the status filter to see them."
            : "No animals match this search."}
        </p>
      ) : (
        <ul className="grid gap-2">
          {animals.map((animal) => (
            <li key={animal.id}>
              <AnimalCard animal={animal} />
            </li>
          ))}
        </ul>
      )}
      <HerdImport />
    </div>
  )
}

function AnimalCard({ animal }: { animal: Animal }) {
  return (
    <Link href={`/animals/${animal.id}`} className="block rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-heading text-xl leading-tight">{animal.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {sexLabel(animal.sex)}
            {animal.breed ? ` · ${animal.breed}` : ""}
            {animal.tag ? ` · tag ${animal.tag}` : ""}
            {animal.birth_date ? ` · born ${formatDate(animal.birth_date)}` : ""}
          </p>
          {animal.status === "deceased" ? (
            <p className="mt-1 text-sm text-foreground">
              Died {animal.status_date ? formatDate(animal.status_date) : "on an unrecorded date"}
              {` · ${animal.death_cause === "other" && animal.death_cause_detail ? animal.death_cause_detail : deathCauseLabel(animal.death_cause, animal.species)}`}
            </p>
          ) : null}
          {animal.status === "butchered" ? (
            <p className="mt-1 text-sm text-foreground">
              Butcher {animal.status_date ? formatDate(animal.status_date) : "date not recorded"}
              {animal.meat_lb !== null ? ` · ${animal.meat_lb} lb ${meatWord(animal.species)}` : ""}
            </p>
          ) : null}
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${SPECIES_TONE[animal.species]}`}>
          {speciesLabel(animal.species)}
        </span>
      </div>
      <p className="mt-2 text-xs tracking-wide text-muted-foreground uppercase">{statusLabel(animal.status)}</p>
    </Link>
  )
}
