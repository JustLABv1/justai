import "./globals.css"
import type { Metadata, Viewport } from "next"

const description =
  "JustAI bündelt Chat, Agenten, Live-Transkription, Wissen und MCP-Werkzeuge in einer selbst gehosteten Oberfläche. Open Source unter AGPL-3.0."

export const metadata: Metadata = {
  title: "JustAI – Deine KI. Deine Infrastruktur. | JustLAB",
  authors: [{ name: "JustLAB", url: "https://justlab.app" }],
  publisher: "JustLAB",
  description,
  openGraph: { title: "JustAI von JustLAB", siteName: "JustLAB", description, type: "website", locale: "de_DE" },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f7" },
    { media: "(prefers-color-scheme: dark)", color: "#141414" },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de">
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
