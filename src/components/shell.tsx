"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { ArrowDownUp, CalendarClock, Plus, Users } from "lucide-react"

const links = [
  { href: "/", label: "Due", icon: CalendarClock },
  { href: "/animals", label: "Herd", icon: Users },
  { href: "/animals/new", label: "Add", icon: Plus },
  { href: "/data", label: "Data", icon: ArrowDownUp },
]

function ThemeToggle() {
  const [light, setLight] = useState(false)
  useEffect(() => {
    setLight(document.documentElement.classList.contains("light"))
  }, [])
  return (
    <button
      type="button"
      className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted"
      onClick={() => {
        const next = !document.documentElement.classList.contains("light")
        document.documentElement.classList.toggle("light", next)
        localStorage.setItem("herdbook-theme", next ? "light" : "dark")
        setLight(next)
      }}
    >
      {light ? "Dark" : "Light"}
    </button>
  )
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <>
      <div className={`mx-auto min-h-dvh w-full max-w-xl px-4 ${pathname === "/login" ? "pb-10" : "pb-28"}`}>
        <header className="flex items-start justify-between gap-2 py-4">
          <Link href="/" className="group">
            <p className="font-heading text-2xl leading-none text-primary">Herd Book</p>
            <p className="mt-1 text-xs tracking-wide text-muted-foreground uppercase">Cattle, sheep, goats, pigs, horses</p>
          </Link>
          {pathname !== "/login" ? (
            <div className="flex flex-wrap items-center justify-end gap-1">
              <Link href="/farm" className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted">
                Farm
              </Link>
              <Link
                href="/settings"
                className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted"
              >
                Defaults
              </Link>
              <ThemeToggle />
              <form method="post" action="/api/logout">
                <button type="submit" className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted">
                  Log out
                </button>
              </form>
            </div>
          ) : null}
        </header>
        {children}
      </div>
      {pathname === "/login" ? null : <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur">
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
      </nav>}
    </>
  )
}
