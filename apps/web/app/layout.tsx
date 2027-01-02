import type { Metadata } from "next"
import {
  Geist,
  Geist_Mono,
  Instrument_Sans,
  Instrument_Serif,
} from "next/font/google"

import "./globals.css"
import { PrivacyProvider } from "@/components/privacy-provider"
import { ServiceWorkerRegister } from "@/components/service-worker-register"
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
  preload: false,
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: {
    default: "Budgex",
    template: "%s · Budgex",
  },
  description:
    "Personal budget tracker: record money in and out, see where it goes, and save toward goals.",
  applicationName: "Budgex",
  openGraph: {
    title: "Budgex — a clear personal finance ledger",
    description:
      "Track spending, plan budgets and bills, grow savings goals and ask questions about your money in plain language.",
    type: "website",
    siteName: "Budgex",
  },
  twitter: {
    card: "summary_large_image",
    title: "Budgex — a clear personal finance ledger",
    description:
      "Track spending, plan budgets and bills, grow savings goals and ask questions about your money in plain language.",
  },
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
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
