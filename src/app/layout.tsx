import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// Archivo is a variable font, so one file carries the 400, 500, 600 and 700 the
// design uses. IBM Plex Mono has no variable cut, so its two weights are named.
// Both are self-hosted by next/font/google. No Google Fonts link tag is served.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Contact Sheet",
  description:
    "A workspace for image generation where no version is ever lost. Every prompt, every edit and every rejection stays on the sheet.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // data-theme carries the palette. Only dark is drawn, so it is fixed here.
  // See design/handoff.md section 4.1.
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${archivo.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ground font-sans text-text">
        {children}
      </body>
    </html>
  );
}
