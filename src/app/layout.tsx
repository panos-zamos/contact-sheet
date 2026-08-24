import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { buildIdentity, buildLabel } from "@/lib/build-id";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// Archivo is variable, so one file carries every weight. IBM Plex Mono is not.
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

/* The two reads must stay literal: `next build` inlines only a literal
   `process.env.NEXT_PUBLIC_...` expression. */
const BUILD = buildLabel(
  buildIdentity(process.env.NEXT_PUBLIC_BUILD_ID, process.env.NEXT_PUBLIC_BUILT_AT),
);

export const metadata: Metadata = {
  title: "Contact Sheet",
  description:
    "A workspace for image generation where no version is ever lost. Every prompt, every edit and every rejection stays on the sheet.",
  other: { build: BUILD },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  /*
    NO `data-theme` HERE. globals.css picks the palette from
    `prefers-color-scheme` for a root that carries no attribute, and one written
    here would answer over every system preference.

    `suppressHydrationWarning` IS NEEDED. The script below sets that attribute
    before React hydrates, so the DOM carries a value the server never rendered.
    The prop covers the `<html>` tag alone, and everything under it stays
    checked. A cookie read on the server would fix the mismatch instead of
    hiding it, and would also make both pages dynamic.

    Do not remove it on a clean console: an earlier measurement ran on port
    3320, the production-build port, where React prints no hydration warning at
    all. Measure on `npm run dev`. See .agents/trace/trace-2.jsonl step 3.
  */
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* The stored palette, applied before the first paint. It must stay a
            plain synchronous script in the head: `async`, `defer` and
            `type="module"` all move it after the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full bg-ground font-sans text-text">
        {children}
        {/* A `footer` and not a `p`. A `p` here is content outside a landmark,
            which axe reports as a `region` violation. */}
        <footer className="build-badge">{BUILD}</footer>
      </body>
    </html>
  );
}
