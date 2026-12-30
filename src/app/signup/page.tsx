import Link from "next/link"
import { redirect } from "next/navigation"
import { currentSession } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const errors: Record<string, string> = {
  bad: "The account could not be created. Try again.",
  email: "Enter an email address.",
  short: "Use at least 8 characters.",
  mismatch: "Those two passwords do not match.",
  taken: "That email already has an account. Sign in instead.",
  rate: "Too many attempts. Wait 15 minutes and try again.",
  secret: "Set SESSION_SECRET, then restart the app.",
}

export const dynamic = "force-dynamic"

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentSession()) redirect("/")
  const query = await searchParams
  const message = query.error ? errors[query.error] || errors.bad : ""

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your herd book</CardTitle>
        <CardDescription>Your animals stay in your own book. Nobody else can open them.</CardDescription>
      </CardHeader>
      <CardContent>
        {message ? <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p> : null}
        <form method="post" action="/api/signup" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required className="h-12 text-base" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="farm_name">Farm or homestead name</Label>
            <Input id="farm_name" name="farm_name" autoComplete="organization" placeholder="Optional" className="h-12 text-base" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className="h-12 text-base" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm">Type the password again</Label>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} className="h-12 text-base" />
          </div>
          <Button type="submit" className="h-12 w-full text-base">
            Create account
          </Button>
        </form>
        <p className="mt-4 text-sm">
          <Link href="/login">Already have an account? Sign in</Link>
        </p>
      </CardContent>
    </Card>
  )
}
