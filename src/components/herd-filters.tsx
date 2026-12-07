"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Choice } from "@/components/choice"
import { BREEDS } from "@/lib/breeds"
import { SPECIES_LABEL } from "@/lib/species"
import type { Species, Status } from "@/lib/types"

export function HerdFilters() {
  const router = useRouter()
  const params = useSearchParams()
  const q = params.get("q") ?? ""
  const species = params.get("species") ?? "all"
  const status = params.get("status") ?? "active"
  const breed = params.get("breed") ?? "all"
  const registered = params.get("registered") ?? "all"
  const breedOptions = species !== "all" ? BREEDS[species as Species] : Object.values(BREEDS).flat()

  function push(next: { q?: string; species?: string; status?: string; breed?: string; registered?: string }) {
    const search = new URLSearchParams(params.toString())
    const speciesValue = next.species ?? species
    const statusValue = next.status ?? status
    const breedValue = next.breed ?? breed
    const registeredValue = next.registered ?? registered
    const query = next.q ?? q
    if (query) search.set("q", query)
    else search.delete("q")
    if (speciesValue && speciesValue !== "all") search.set("species", speciesValue)
    else search.delete("species")
    if (statusValue && statusValue !== "active") search.set("status", statusValue)
    else search.delete("status")
    if (breedValue && breedValue !== "all") search.set("breed", breedValue)
    else search.delete("breed")
    if (registeredValue && registeredValue !== "all") search.set("registered", registeredValue)
    else search.delete("registered")
    const qs = search.toString()
    router.push(qs ? `/animals?${qs}` : "/animals")
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        push({ q: String(data.get("q") ?? "") })
      }}
    >
      <Input
        name="q"
        defaultValue={q}
        placeholder="Search name, tag, breed, color, parents"
        className="h-11 bg-card text-base md:text-base"
        aria-label="Search the herd"
      />
      <div className="grid grid-cols-2 gap-3">
        <Choice
          name="species_filter"
          value={species}
          onValueChange={(value) => push({ species: value as Species | "all", breed: "all" })}
          options={[
            { value: "all", label: "All species" },
            ...(Object.keys(SPECIES_LABEL) as Species[]).map((item) => ({ value: item, label: SPECIES_LABEL[item] })),
          ]}
        />
        <Choice
          name="status_filter"
          value={status}
          onValueChange={(value) => push({ status: value as Status | "all" })}
          options={[
            { value: "all", label: "Any status" },
            { value: "active", label: "Active" },
            { value: "sold", label: "Sold" },
            { value: "butchered", label: "Sent to butcher" },
            { value: "deceased", label: "Deceased" },
          ]}
        />
        <Choice
          name="breed_filter"
          value={breedOptions.includes(breed) ? breed : "all"}
          onValueChange={(value) => push({ breed: value })}
          options={[{ value: "all", label: "All breeds" }, ...breedOptions.map((item) => ({ value: item, label: item }))]}
        />
        <Choice
          name="registered_filter"
          value={registered}
          onValueChange={(value) => push({ registered: value })}
          options={[
            { value: "all", label: "Registration" },
            { value: "yes", label: "Registered" },
            { value: "no", label: "Not registered" },
          ]}
        />
      </div>
    </form>
  )
}
