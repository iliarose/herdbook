import { FormBox } from "@/components/form-box"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  deleteWebsitePhoto,
  publishAnimalAction,
  removeAnimalWebsiteAction,
  uploadWebsitePhoto,
} from "@/lib/website-actions"
import { suggestedWebsiteTags } from "@/lib/mmf"
import { listPhotos, type AnimalWeb } from "@/lib/mmf-sync"

const field = "h-11 bg-card text-base md:text-base"

export function WebsitePanel({ animal }: { animal: AnimalWeb }) {
  let tags: string[] = []
  try {
    tags = animal.website_tags ? (JSON.parse(animal.website_tags) as string[]) : []
  } catch {
    tags = []
  }
  const suggestions = suggestedWebsiteTags(animal).filter((tag) => !tags.includes(tag))
  const photos = listPhotos("animal", animal.id)
  return (
    <section className="grid gap-3" id="website">
      <div>
        <h2 className="text-xl">Website</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {animal.website_id
            ? `Linked to ${animal.website_id}${animal.website_last_synced ? ` · last sent ${animal.website_last_synced.slice(0, 16).replace("T", " ")}` : ""}.`
            : "Not on the website yet."}
          {animal.breed === "Mini Jersey" ? " Mini Jersey is sent as Miniature Jersey." : ""}
        </p>
        {animal.website_sync_error ? (
          <p className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            The website was not updated: {animal.website_sync_error} Save again or press Publish to retry.
          </p>
        ) : null}
      </div>
      <FormBox action={publishAnimalAction} submitLabel={animal.website_id ? "Update on website" : "Publish to website"}>
        <input type="hidden" name="id" value={animal.id} />
        <label className="grid gap-1 text-sm">
          Website status
          <select name="website_status" defaultValue={animal.website_status || "herd"} className="h-11 rounded-lg border border-input bg-card px-3">
            <option value="herd">In the herd</option>
            <option value="for-sale">For sale</option>
            <option value="pending">Pending</option>
            <option value="sold">Sold</option>
          </select>
        </label>
        <Input className={field} name="website_price" defaultValue={animal.website_price ?? ""} placeholder="Price text, or leave empty for Contact for price" aria-label="Website price" />
        <Input className={field} name="website_nickname" defaultValue={animal.website_nickname ?? ""} placeholder="Nickname" aria-label="Nickname" />
        <Input className={field} name="website_sex" defaultValue={animal.website_sex ?? ""} placeholder='Public sex text, such as Heifer calf' aria-label="Public sex" />
        <Textarea name="website_description" defaultValue={animal.website_description ?? ""} rows={4} placeholder="Public description" />
        <Input className={field} name="website_tags" defaultValue={tags.join(", ")} placeholder="Tags, separated by commas" aria-label="Tags" />
        {suggestions.length ? <p className="text-xs text-muted-foreground">Suggestions from her record: {suggestions.join(", ")}. Add any you want to the tags box.</p> : null}
      </FormBox>
      <p className="text-xs text-muted-foreground">Publish saves these details here and sends them. If the website rejects the update, the herd copy is still kept and the error stays on this page.</p>
      {animal.website_id ? (
        <FormBox action={removeAnimalWebsiteAction} submitLabel="Remove from website" variant="destructive" confirmMessage={`Remove ${animal.name} from the website? The herd record stays.`}>
          <input type="hidden" name="id" value={animal.id} />
        </FormBox>
      ) : null}
      <div className="grid gap-2">
        <h3 className="font-medium">Photos</h3>
        {photos.length === 0 ? <p className="text-sm text-muted-foreground">No photos yet. JPEG, PNG, or WebP, up to 8 MB. HEIC is not accepted.</p> : null}
        {photos.map((photo) => (
          <div key={photo.id} className="flex items-center justify-between gap-3 rounded-lg bg-card px-3 py-2 ring-1 ring-foreground/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/local-photo/${photo.id}`} alt={photo.alt || animal.name} className="h-16 w-16 rounded-md object-cover" />
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">{photo.remote_name ? "On the website" : "Only in Herd Book"}</p>
            <FormBox action={deleteWebsitePhoto} submitLabel="Delete" variant="outline">
              <input type="hidden" name="photo_id" value={photo.id} />
            </FormBox>
          </div>
        ))}
        <FormBox action={uploadWebsitePhoto} submitLabel="Add photo">
          <input type="hidden" name="kind" value="animal" />
          <input type="hidden" name="owner_id" value={animal.id} />
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp,.heic,.heif" aria-label="Photo" />
          <Input className={field} name="alt" placeholder="Alt text (optional)" aria-label="Alt text" />
        </FormBox>
      </div>
    </section>
  )
}
