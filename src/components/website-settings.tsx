"use client"

import { useState } from "react"
import { FormBox } from "@/components/form-box"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { importWebsiteCollection, linkWebsiteAnimalsAction, saveMmfSettings, testWebsiteConnection } from "@/lib/website-actions"

const field = "h-11 bg-card text-base md:text-base"

export function WebsiteSettings({ baseUrl, hasKey, keyFromEnv }: { baseUrl: string; hasKey: boolean; keyFromEnv: boolean }) {
  const [testMessage, setTestMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-xl">Farm website</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {keyFromEnv
            ? "The API key is set in the server environment. It is not shown here."
            : hasKey
              ? "A key is saved in the herd database on this machine. Leave the box blank to keep it. Pasting a new key replaces it."
              : "Paste the website API key. It is stored in the herd database and never sent back to the browser."}
        </p>
      </div>
      <FormBox action={saveMmfSettings} submitLabel="Save website settings">
        <Input className={field} name="base_url" defaultValue={baseUrl} aria-label="Website API base URL" />
        <Input className={field} name="api_key" type="password" autoComplete="off" placeholder={hasKey ? "Key saved" : "Paste API key"} aria-label="Website API key" />
      </FormBox>
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void testWebsiteConnection().then((result) => {
            setTestMessage("error" in result ? result.error : result.message || "Connected.")
            setBusy(false)
          })
        }}
      >
        {busy ? "Testing…" : "Test connection"}
      </Button>
      {testMessage ? <p className="text-sm">{testMessage}</p> : null}
      <div className="grid gap-2">
        <FormBox action={linkWebsiteAnimalsAction} submitLabel="Link animals from the website">
          <p className="text-sm text-muted-foreground">Matches by name and stores the website id. Hermonie in this book is renamed Hermione. Nothing on the website is edited or deleted.</p>
        </FormBox>
        <FormBox action={importWebsiteCollection} submitLabel="Import products">
          <input type="hidden" name="kind" value="product" />
        </FormBox>
        <FormBox action={importWebsiteCollection} submitLabel="Import favorites">
          <input type="hidden" name="kind" value="favorite" />
        </FormBox>
        <FormBox action={importWebsiteCollection} submitLabel="Import recipes">
          <input type="hidden" name="kind" value="recipe" />
        </FormBox>
      </div>
    </section>
  )
}
