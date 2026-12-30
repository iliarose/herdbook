import Link from "next/link"
import { FormBox } from "@/components/form-box"
import { PhotoFileInput } from "@/components/photo-file"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { requireOwner } from "@/lib/auth"
import { getDb } from "@/lib/db"
import {
  publishFavoriteAction,
  publishProductAction,
  publishRecipeAction,
  removeFavoriteAction,
  removeProductAction,
  removeRecipeAction,
  uploadWebsitePhoto,
} from "@/lib/website-actions"

const field = "h-11 bg-card text-base md:text-base"

export default async function FarmPage() {
  await requireOwner()
  const db = await getDb()
  const products = await db.prepare("SELECT * FROM farm_products WHERE user_id = 1 ORDER BY sort_order, name").all() as Record<string, string | number | null>[]
  const favorites = await db.prepare("SELECT * FROM farm_favorites WHERE user_id = 1 ORDER BY name").all() as Record<string, string | null>[]
  const recipes = await db.prepare("SELECT * FROM farm_recipes WHERE user_id = 1 ORDER BY title").all() as Record<string, string | null>[]
  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl">Farm website</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Products, favorites, and recipes are kept in Herd Book and sent to minimintfarm.com when you publish. Connect the API key under Defaults. Product categories must already exist on the site (freeze-dried and beef).
        </p>
        <Link href="/settings" className="mt-2 inline-block text-sm text-primary underline-offset-4 hover:underline">Website settings</Link>
      </div>

      <section className="grid gap-3">
        <h2 className="text-xl">Products</h2>
        <RecordForm action={publishProductAction} submit="Save and publish product">
          <Input className={field} name="name" required placeholder="Name" aria-label="Product name" />
          <Input className={field} name="category" required placeholder="Category, such as beef" aria-label="Category" />
          <Input className={field} name="size" placeholder="Size" aria-label="Size" />
          <Input className={field} name="price" placeholder="Price" aria-label="Price" />
          <Input className={field} name="availability" placeholder="Availability" aria-label="Availability" />
          <Input className={field} name="sort_order" placeholder="Order" aria-label="Order" />
          <Textarea name="description" rows={3} placeholder="Description" />
        </RecordForm>
        {products.map((row) => (
          <article key={String(row.id)} className="grid gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.name}</p>
            <p className="text-sm text-muted-foreground">{row.category} {row.website_id ? `· on the site as ${row.website_id}` : "· not published"}</p>
            {row.sync_error ? <p className="text-sm text-destructive">{String(row.sync_error)}</p> : null}
            <Remove action={removeProductAction} id={Number(row.id)} />
            <PhotoAdd kind="product" id={Number(row.id)} />
          </article>
        ))}
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl">Favorites</h2>
        <RecordForm action={publishFavoriteAction} submit="Save and publish favorite">
          <Input className={field} name="name" required placeholder="Name" aria-label="Favorite name" />
          <Input className={field} name="category" placeholder="Category" aria-label="Favorite category" />
          <Input className={field} name="link" placeholder="Link" aria-label="Link" />
          <Input className={field} name="price_note" placeholder="Price note" aria-label="Price note" />
          <Textarea name="description" rows={3} placeholder="Description" />
        </RecordForm>
        {favorites.map((row) => (
          <article key={String(row.id)} className="grid gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.name}</p>
            <p className="text-sm text-muted-foreground">{row.website_id ? `On the site as ${row.website_id}` : "Not published"}</p>
            {row.sync_error ? <p className="text-sm text-destructive">{row.sync_error}</p> : null}
            <Remove action={removeFavoriteAction} id={Number(row.id)} />
            <PhotoAdd kind="favorite" id={Number(row.id)} />
          </article>
        ))}
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl">Recipes</h2>
        <RecordForm action={publishRecipeAction} submit="Save and publish recipe">
          <Input className={field} name="title" required placeholder="Title" aria-label="Title" />
          <Input className={field} name="slug" placeholder="Slug, used as recipe.html?id=" aria-label="Slug" />
          <Textarea name="summary" rows={2} placeholder="Summary" />
          <Input className={field} name="prep_time" placeholder="Prep time" aria-label="Prep time" />
          <Input className={field} name="cook_time" placeholder="Cook time" aria-label="Cook time" />
          <Input className={field} name="servings" placeholder="Servings" aria-label="Servings" />
          <Textarea name="ingredients" rows={4} placeholder="One ingredient per line" />
          <Textarea name="steps" rows={4} placeholder="One step per line" />
          <Textarea name="notes" rows={2} placeholder="Notes" />
          <Textarea name="tags" rows={2} placeholder="One tag per line" />
          <Input className={field} name="date_published" type="date" aria-label="Date published" />
        </RecordForm>
        {recipes.map((row) => (
          <article key={String(row.id)} className="grid gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
            <p className="font-medium">{row.title}</p>
            <p className="text-sm text-muted-foreground">{row.website_id ? `recipe.html?id=${row.slug}` : "Not published"}</p>
            {row.sync_error ? <p className="text-sm text-destructive">{row.sync_error}</p> : null}
            <Remove action={removeRecipeAction} id={Number(row.id)} />
            <PhotoAdd kind="recipe" id={Number(row.id)} />
          </article>
        ))}
      </section>
    </div>
  )
}

function RecordForm({ action, submit, children }: { action: (form: FormData) => Promise<{ error: string } | { ok: true; message?: string }>; submit: string; children: React.ReactNode }) {
  return <FormBox action={action} submitLabel={submit}>{children}</FormBox>
}

function Remove({ action, id }: { action: (form: FormData) => Promise<{ error: string } | { ok: true; message?: string }>; id: number }) {
  return (
    <FormBox action={action} submitLabel="Remove from website" variant="outline">
      <input type="hidden" name="id" value={id} />
    </FormBox>
  )
}

function PhotoAdd({ kind, id }: { kind: string; id: number }) {
  return (
    <FormBox action={uploadWebsitePhoto} submitLabel="Add photo" variant="secondary">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="owner_id" value={id} />
      <PhotoFileInput />
    </FormBox>
  )
}
