"use client"

import { useState } from "react"
import { FormBox } from "@/components/form-box"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { saveSettings } from "@/lib/actions"
import { SPECIES_LABEL } from "@/lib/species"
import type { Species, SpeciesSetting } from "@/lib/types"

const order: Species[] = ["cattle", "sheep", "goat", "pig", "horse"]

export function SettingsForm({ settings, halterOn }: { settings: SpeciesSetting[]; halterOn: boolean }) {
  const [halter, setHalter] = useState(halterOn)
  const bySpecies = new Map(settings.map((row) => [row.species, row]))
  return (
    <FormBox action={saveSettings} submitLabel="Save defaults">
      <input type="hidden" name="halter_enabled" value={halter ? "1" : "0"} />
      <label className="flex items-start gap-2 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
        <Checkbox checked={halter} onCheckedChange={(checked) => setHalter(checked === true)} />
        <span>
          <span className="font-medium">Halter training</span>
          <span className="mt-1 block text-muted-foreground">
            Off by default. When on, it applies only to females: a start age, a status, and dashboard reminders. Males and animals with unknown sex are left out.
          </span>
        </span>
      </label>
      <div className="grid gap-4">
        {order.map((species) => {
          const row = bySpecies.get(species)
          if (!row) return null
          return (
            <fieldset key={species} className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <legend className="font-heading text-xl">{SPECIES_LABEL[species]}</legend>
              <NumberField label="Heat cycle (days)" name={`${species}_cycle_days`} defaultValue={row.cycle_days} />
              <NumberField label="Gestation (days)" name={`${species}_gestation_days`} defaultValue={row.gestation_days} />
              <NumberField label="Hoof trim interval (days)" name={`${species}_hoof_interval_days`} defaultValue={row.hoof_interval_days} />
              {halter ? (
                <NumberField
                  label="Start halter training at (days old)"
                  name={`${species}_halter_start_age_days`}
                  defaultValue={row.halter_start_age_days}
                />
              ) : null}
            </fieldset>
          )
        })}
      </div>
    </FormBox>
  )
}

function NumberField({ label, name, defaultValue }: { label: string; name: string; defaultValue: number }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} className="h-11 bg-background text-base md:text-base" name={name} inputMode="numeric" required defaultValue={defaultValue} />
    </div>
  )
}
