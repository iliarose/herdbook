import { AnimalForm } from "@/components/animal-form"
import { halterEnabled, listAnimals } from "@/lib/db"

export default async function NewAnimalPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl">Add an animal</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sex can stay unknown. A dam or sire is only filled in when you know it.</p>
      </div>
      <AnimalForm herd={await listAnimals()} halterEnabled={await halterEnabled()} />
    </div>
  )
}
