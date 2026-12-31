import type { Metadata } from "next"
import {
  Geist,
  Geist_Mono,
  Instrument_Sans,
  Instrument_Serif,
} from "next/font/google"

import "./globals.css"
import { PrivacyProvider } from "@/components/privacy-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@/lib/utils"

const instrumentSansHeading = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
})

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
})

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "Budgex",
  description:
    "Personal budget tracker: record money in and out, see where it goes, and save toward goals.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        fontSans.variable,
        geistMono.variable,
        instrumentSansHeading.variable,
        instrumentSerif.variable
      )}
    >
      <body>
        <ThemeProvider>
          <PrivacyProvider>{children}</PrivacyProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
