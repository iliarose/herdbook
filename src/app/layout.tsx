import type { Metadata, Viewport } from "next"
import { Fraunces, Outfit } from "next/font/google"
import { headers } from "next/headers"
import { Shell } from "@/components/shell"
import { requireUser } from "@/lib/auth"
import "./globals.css"

const sans = Outfit({
  subsets: ["latin"],
  variable: "--font-app-sans",
})

const heading = Fraunces({
  subsets: ["latin"],
  variable: "--font-app-heading",
})

export const metadata: Metadata = {
  title: "Herd Book",
  description: "A livestock ledger for cattle, sheep, goats, pigs, and horses.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Herd Book" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a1f1d",
}

export const dynamic = "force-dynamic"

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = (await headers()).get("x-herdbook-pathname") || ""
  const open = pathname === "/login" || pathname === "/signup"
  const session = open ? null : await requireUser()
  return (
    <html lang="en" className="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('herdbook-theme')==='light'){document.documentElement.classList.add('light')}}catch(e){}",
          }}
        />
      </head>
      <body className={`${sans.variable} ${heading.variable} antialiased`}>
        <Shell viewer={session}>{children}</Shell>
      </body>
    </html>
  )
}
