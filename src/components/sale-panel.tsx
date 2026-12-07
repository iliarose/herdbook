"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FormBox } from "@/components/form-box"
import { markSold, undoSale } from "@/lib/actions"
import { formatDate } from "@/lib/dates"

const field = "h-11 bg-card text-base md:text-base"

export function SalePanel({
  id,
  name,
  status,
  statusDate,
  buyer,
  price,
  notes,
}: {
  id: number
  name: string
  status: string
  statusDate: string | null
  buyer: string | null
  price: string | null
  notes: string | null
}) {
  const [open, setOpen] = useState(false)
  if (status === "deceased" || status === "butchered") return null
  if (status === "sold") {
    return (
      <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div>
          <h2 className="text-xl">Sold</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {statusDate ? formatDate(statusDate) : "Date not recorded"}
            {buyer ? ` · buyer ${buyer}` : ""}
            {price ? ` · ${price}` : ""}
          </p>
          {notes ? <p className="mt-2 text-sm">{notes}</p> : null}
          <p className="mt-2 text-sm text-muted-foreground">
            {name} stays in the book, with parents, offspring, and history. The active herd list and reminders skip sold animals.
          </p>
        </div>
        <FormBox action={undoSale} submitLabel="Undo sale" variant="outline" confirmMessage={`Return ${name} to the active herd?`}>
          <input type="hidden" name="id" value={id} />
        </FormBox>
      </div>
    )
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" className="h-11 px-4" />}>Mark as sold</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {name} as sold</DialogTitle>
          <DialogDescription>
            {name} stays in the pedigree and history, and leaves the active herd and the reminder list.
          </DialogDescription>
        </DialogHeader>
        <FormBox action={markSold} submitLabel="Save sale" onDone={() => setOpen(false)}>
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-1.5">
            <Label htmlFor="sale-date">Sale date</Label>
            <Input id="sale-date" className={field} type="date" name="status_date" required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sale-buyer">Buyer</Label>
            <Input id="sale-buyer" className={field} name="buyer" placeholder="Optional" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sale-price">Price</Label>
            <Input id="sale-price" className={field} name="sale_price" placeholder="Optional" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sale-notes">Notes</Label>
            <Textarea id="sale-notes" name="status_notes" rows={3} placeholder="Optional" />
          </div>
        </FormBox>
      </DialogContent>
    </Dialog>
  )
}
