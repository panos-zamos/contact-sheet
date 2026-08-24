import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { buildIdentity, buildLabel } from "@/lib/build-id";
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

/*
  The build identity.

  The droplet never builds. `scripts/deploy.sh` makes the image on a laptop and
  ships it with `docker save | ssh 'docker load'`, so nothing at run time can
  read git. Both values arrive as Docker build arguments, the Dockerfile turns
  them into NEXT_PUBLIC_ variables, and `next build` inlines them here. The
  commit string is the same COMMIT_TAG that names the second image tag, so the
  badge and the tag can never disagree.

  `npm run dev` sets no build argument and shows `dev`. A `-dirty` suffix on the
  commit means the working tree was not clean when the image was made. It is
  true, so it is drawn.

  The fallback and the label format live in `src/lib/build-id.ts`, because
  `/api/health` answers the same pair for the deploy check and the two must not
  drift. The two reads stay literal here: `next build` inlines only a literal
  `process.env.NEXT_PUBLIC_...` expression.
*/
const BUILD = buildLabel(
  buildIdentity(process.env.NEXT_PUBLIC_BUILD_ID, process.env.NEXT_PUBLIC_BUILT_AT),
);

export const metadata: Metadata = {
  title: "Contact Sheet",
  description:
    "A workspace for image generation where no version is ever lost. Every prompt, every edit and every rejection stays on the sheet.",
  // The same string in the head. `curl -s https://sheet.holisticagency.com |
  // grep 'name="build"'` then answers "what is deployed" with no browser.
  other: { build: BUILD },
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
        {/* The badge is the last thing in the body, so a screen reader reaches
            it after the sheet and never before it. It is drawn in the top right
            corner of the header band, which is empty in every state of the key
            panel: that band is the only place outside the five columns of
            design/miller-columns.html, and the columns keep every pixel they
            had. See the .build-badge rule in globals.css.

            A `footer` and not a `p`. A `p` here is the only content of the page
            outside a landmark, and axe reported one `region` violation for it
            where the page had none. A footer whose parent is the body is the
            contentinfo landmark, which is what this text is. */}
        <footer className="build-badge">{BUILD}</footer>
      </body>
    </html>
  );
}
