"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { FormBox } from "@/components/form-box"
import { deleteAnimal } from "@/lib/actions"

export function DeleteAnimal({ id, name }: { id: number; name: string }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="destructive" className="h-11 px-4" />}>
        Delete {name}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>
            Medicines, vaccines, heats, breedings, hoof trims, and notes on {name} are removed. Offspring stay in the book and keep {name} written in as a parent.
          </DialogDescription>
        </DialogHeader>
        <FormBox action={deleteAnimal} submitLabel={`Delete ${name}`} pendingLabel="Deleting…" variant="destructive">
          <input type="hidden" name="id" value={id} />
        </FormBox>
      </DialogContent>
    </Dialog>
  )
}
