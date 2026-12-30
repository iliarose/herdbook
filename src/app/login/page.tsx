import Link from "next/link"
import { redirect } from "next/navigation"
import { currentSession, safeNext } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const errors: Record<string, string> = {
  bad: "That email or password does not match.",
  rate: "Too many sign-in attempts. Wait 15 minutes and try again.",
  secret: "Set SESSION_SECRET, then restart the app.",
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
  const message = query.error ? errors[query.error] : ""

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Open your own herd book with the email and password for this account.</CardDescription>
      </CardHeader>
      <CardContent>
        {message ? <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p> : null}
        <form method="post" action="/api/login" className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required className="h-12 text-base" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-12 text-base" />
          </div>
          <Button type="submit" className="h-12 w-full text-base">
            Sign in
          </Button>
        </form>
        <p className="mt-4 text-sm">
          <Link href="/signup">Need an account? Sign up</Link>
        </p>
      </CardContent>
    </Card>
  )
}
