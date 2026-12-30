import Link from "next/link"
import { halterEnabled, listAnimals, listBreedings, listHeats, listHooves, listImportLog, listSettings, listTreatments } from "@/lib/db"
import { buildAgenda } from "@/lib/due"
import { formatDate, relativeDay, todayISO } from "@/lib/dates"
import { meatWord } from "@/lib/outcomes"
import { SPECIES_LABEL, SPECIES_TONE, speciesLabel } from "@/lib/species"
import type { DueItem, DueKind } from "@/lib/due"
import type { Species } from "@/lib/types"

const kindLabel: Record<DueKind, string> = {
  heat: "Heat",
  due: "Due date",
  hoof: "Hooves",
  halter: "Halter",
  withdrawal: "Withdrawal",
}

export default async function DashboardPage() {
  const today = todayISO()
  const animals = await listAnimals()
  const agenda = buildAgenda({
    animals,
    heats: await listHeats(),
    breedings: await listBreedings(),
    hooves: await listHooves(),
    treatments: await listTreatments(),
    settings: await listSettings(),
    today,
    halterEnabled: await halterEnabled(),
  })
  const partial = (await listImportLog()).some((entry) => entry.kind === "source")
  const soon = agenda.upcoming.filter((item) => item.days <= 30)
  const later = agenda.upcoming.filter((item) => item.days > 30 && item.days <= 90)
  const year = today.slice(0, 4)
  const meat = (["cattle", "sheep", "goat", "pig", "horse"] as Species[])
    .map((species) => {
      const pounds = animals
        .filter((animal) => animal.species === species && animal.status === "butchered" && animal.status_date?.startsWith(year))
        .reduce((sum, animal) => sum + (animal.meat_lb || 0), 0)
      return { species, pounds }
    })
    .filter((item) => item.pounds > 0)
  const counts = (["cattle", "sheep", "goat", "pig", "horse"] as Species[]).map((species) => ({
    species,
    total: animals.filter((animal) => animal.species === species).length,
    active: animals.filter((animal) => animal.species === species && animal.status === "active").length,
  }))

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl">What’s coming up</h1>
        <p className="mt-1 text-sm text-muted-foreground">{formatDate(today)}</p>
      </div>

      {animals.length === 0 ? (
        <section className="grid gap-3 rounded-xl bg-card px-4 py-6 ring-1 ring-foreground/10">
          <h2 className="text-2xl">Welcome to your herd book</h2>
          <p className="text-sm text-muted-foreground">Nothing is in this book yet. Add the first animal, or import a spreadsheet from the herd page.</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/animals/new" className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
              Add your first animal
            </Link>
            <Link href="/animals" className="inline-flex h-11 items-center rounded-lg bg-secondary px-4 text-sm font-medium text-secondary-foreground">
              Import from spreadsheet
            </Link>
          </div>
        </section>
      ) : null}

      {meat.length ? (
        <section className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
          <h2 className="text-xl">Meat back in {year}</h2>
          <ul className="mt-2 grid gap-1 text-base">
            {meat.map((item) => (
              <li key={item.species}>
                {item.pounds} lb of {meatWord(item.species)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {partial ? (
        <Link href="/notebook" className="rounded-xl bg-accent px-4 py-3 text-sm leading-relaxed text-accent-foreground">
          The calving notebook is loaded. Open notebook notes for every merge, spelling, and blank year.
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {counts.map((item) => (
          <Link
            key={item.species}
            href={`/animals?species=${item.species}`}
            className="rounded-xl bg-card px-3 py-3 ring-1 ring-foreground/10"
          >
            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${SPECIES_TONE[item.species]}`}>
              {SPECIES_LABEL[item.species]}
            </span>
            <p className="mt-2 font-heading text-2xl leading-none">{item.active}</p>
            <p className="text-xs text-muted-foreground">{item.total === item.active ? "active" : `${item.total} in the book`}</p>
          </Link>
        ))}
      </div>

      <DueGroup title="Overdue" empty="Nothing overdue." items={agenda.overdue} today={today} />
      <DueGroup title="Next 30 days" empty="Nothing due in the next 30 days." items={soon} today={today} />
      <DueGroup title="Later, within 90 days" empty="Nothing else in the next 90 days." items={later} today={today} />

      {agenda.undated.length ? (
        <section className="grid gap-2">
          <h2 className="text-xl">Can’t date yet</h2>
          {agenda.undated.map((item) => (
            <Link key={`${item.animalId}-${item.title}`} href={`/animals/${item.animalId}`} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
              <p className="font-medium">{item.animalName}</p>
              <p className="text-sm text-muted-foreground">{item.title}</p>
            </Link>
          ))}
        </section>
      ) : null}

      {agenda.neverTrimmed.length ? (
        <section className="grid gap-2">
          <h2 className="text-xl">No hoof trim logged</h2>
          <p className="text-sm text-muted-foreground">Active animals with no trim on file. This is not a due date.</p>
          <ul className="flex flex-wrap gap-2">
            {agenda.neverTrimmed.map((animal) => (
              <li key={animal.id}>
                <Link href={`/animals/${animal.id}#hooves`} className="inline-flex min-h-10 items-center rounded-full bg-card px-3 text-sm ring-1 ring-foreground/10">
                  {animal.name}
                  <span className="ml-2 text-muted-foreground">{speciesLabel(animal.species)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function DueGroup({ title, empty, items, today }: { title: string; empty: string; items: DueItem[]; today: string }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-xl">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : null}
      {items.map((item) => (
        <Link
          key={`${item.kind}-${item.animalId}-${item.date}-${item.title}`}
          href={`/animals/${item.animalId}`}
          className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium">{item.animalName}</p>
            <p className={`text-sm ${item.days < 0 ? "text-destructive" : "text-muted-foreground"}`}>{relativeDay(item.date, today)}</p>
          </div>
          <p className="text-sm text-muted-foreground">
            {kindLabel[item.kind]} · {item.title} · {formatDate(item.date)}
          </p>
        </Link>
      ))}
    </section>
  )
}
