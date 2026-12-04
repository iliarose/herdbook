import { FormBox } from "@/components/form-box"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { saveSettings } from "@/lib/actions"
import { listSettings } from "@/lib/db"
import { SPECIES_LABEL } from "@/lib/species"
import type { Species } from "@/lib/types"

const order: Species[] = ["cattle", "sheep", "goat", "pig", "horse"]

export default function SettingsPage() {
  const settings = listSettings()
  const bySpecies = new Map(settings.map((row) => [row.species, row]))
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl">Defaults</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Heat cycles start where you asked: cattle 21, sheep 17, goats 21, pigs 21, horses 21. Gestation, hoof interval, and the age to start halter training are starting guesses, not from the calving notebook. Change them to match how you work. A heat, breeding, or trim that already saved its own number keeps that number.
        </p>
      </div>
      <FormBox action={saveSettings} submitLabel="Save defaults">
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
                <NumberField label="Start halter training at (days old)" name={`${species}_halter_start_age_days`} defaultValue={row.halter_start_age_days} />
              </fieldset>
            )
          })}
        </div>
      </FormBox>
      <p className="text-sm text-muted-foreground">
        Pigs often don’t need trims — lengthen that interval or ignore the reminder. Horse hooves here start at 42 days, about a six-week farrier visit. Cattle gestation starts at 283 days.
      </p>
    </div>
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
