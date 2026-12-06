import { SettingsForm } from "@/components/settings-form"
import { WebsiteSettings } from "@/components/website-settings"
import { halterEnabled, listSettings } from "@/lib/db"
import { websiteSettings } from "@/lib/mmf-sync"

export default async function SettingsPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-3xl">Defaults</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Heat cycles start where you asked: cattle 21, sheep 17, goats 21, pigs 21, horses 21. Gestation and hoof interval are starting guesses, not from the calving notebook. A heat, breeding, or trim that already saved its own number keeps that number.
        </p>
      </div>
      <SettingsForm settings={await listSettings()} halterOn={await halterEnabled()} />
      <WebsiteSettings {...await websiteSettings()} />
      <p className="text-sm text-muted-foreground">
        Pigs often don’t need trims — lengthen that interval or ignore the reminder. Horse hooves here start at 42 days, about a six-week farrier visit. Cattle gestation starts at 283 days.
      </p>
    </div>
  )
}
