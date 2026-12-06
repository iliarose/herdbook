import { redirect } from "next/navigation"
import { currentSession, passwordConfigured, safeNext } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const errors: Record<string, string> = {
  bad: "That password does not match.",
  rate: "Too many sign-in attempts. Wait 15 minutes and try again.",
  short: "Use at least 8 characters.",
  mismatch: "Those two passwords do not match.",
  secret: "Set SESSION_SECRET in the Passenger environment form, then restart the app.",
  configured: "A password is already set. Sign in with it.",
}

export const dynamic = "force-dynamic"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>
}) {
  if (await currentSession()) redirect("/")
  const query = await searchParams
  const next = safeNext(query.next || "/")
  const setup = !await passwordConfigured()
  const message = query.error ? errors[query.error] : ""

  return (
    <Card>
      <CardHeader>
        <CardTitle>{setup ? "Choose a password" : "Sign in"}</CardTitle>
        <CardDescription>
          {setup
            ? "This herd book has no password yet. The one you choose is stored on this machine as a scrypt hash. On HostGator, set HERDBOOK_PASSWORD instead and skip this screen."
            : "This book stays on your server. Sign in with the herd password."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {message ? <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p> : null}
        <form method="post" action="/api/login" className="flex flex-col gap-4">
          <input type="hidden" name="mode" value={setup ? "setup" : "login"} />
          <input type="hidden" name="next" value={next} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">{setup ? "Password" : "Herd password"}</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={setup ? "new-password" : "current-password"}
              required
              minLength={setup ? 8 : undefined}
              className="h-12 text-base"
            />
          </div>
          {setup ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="confirm">Type it again</Label>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} className="h-12 text-base" />
            </div>
          ) : null}
          <Button type="submit" className="h-12 w-full text-base">
            {setup ? "Save password and open the book" : "Sign in"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
