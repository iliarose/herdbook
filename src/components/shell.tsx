"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowDownUp, CalendarClock, Plus, Users } from "lucide-react"

const links = [
  { href: "/", label: "Due", icon: CalendarClock },
  { href: "/animals", label: "Herd", icon: Users },
  { href: "/animals/new", label: "Add", icon: Plus },
  { href: "/data", label: "Data", icon: ArrowDownUp },
]

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <>
      <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-28">
        <header className="flex items-center justify-between py-4">
          <Link href="/" className="group">
            <p className="font-heading text-2xl leading-none text-primary">Herd Book</p>
            <p className="mt-1 text-xs tracking-wide text-muted-foreground uppercase">Cattle, sheep, goats, pigs, horses</p>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/farm" className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted">
              Farm
            </Link>
            <Link
              href="/settings"
              className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted"
            >
              Defaults
            </Link>
          </div>
        </header>
        {children}
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-4 pb-[env(safe-area-inset-bottom)]">
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : link.href === "/animals"
                  ? pathname === "/animals" ||
                    (pathname.startsWith("/animals/") && !pathname.startsWith("/animals/new"))
                  : pathname === link.href || pathname.startsWith(`${link.href}/`)
            const Icon = link.icon
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="size-5" aria-hidden />
                {link.label}
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
