import Link from "next/link"

export default function NotFound() {
  return (
    <div className="grid gap-3 py-10">
      <h1 className="text-2xl">That page isn’t in the book</h1>
      <p className="text-sm text-muted-foreground">The animal may have been deleted, or the link is old.</p>
      <Link href="/animals" className="text-primary underline-offset-4 hover:underline">
        Back to the herd
      </Link>
    </div>
  )
}
