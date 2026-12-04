import type { Metadata, Viewport } from "next"
import { Fraunces, Outfit } from "next/font/google"
import { Shell } from "@/components/shell"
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
  themeColor: "#6d3328",
}

export const dynamic = "force-dynamic"

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${heading.variable} antialiased`}>
        <Shell>{children}</Shell>
      </body>
    </html>
  )
}
