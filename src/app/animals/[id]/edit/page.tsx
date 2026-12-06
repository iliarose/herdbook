import { notFound } from "next/navigation"
import { AnimalForm } from "@/components/animal-form"
import { DeleteAnimal } from "@/components/delete-animal"
import { getAnimal, halterEnabled, listAnimals } from "@/lib/db"

export default async function EditAnimalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const animal = await getAnimal(Number(id))
  if (!animal) notFound()
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl">Edit {animal.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Changes are written to the herd book on this machine.</p>
      </div>
      <AnimalForm animal={animal} herd={await listAnimals()} halterEnabled={await halterEnabled()} />
      <DeleteAnimal id={animal.id} name={animal.name} />
    </div>
  )
}
