import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { buildIdentity, buildLabel } from "@/lib/build-id";
import { THEME_SCRIPT } from "@/lib/theme";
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
  /*
    No data-theme here, issue #26.

    The attribute used to be fixed at `dark`, because only the dark screens were
    drawn. Both palettes are drawn now, and the attribute has to be absent for
    the visitor who never presses the switch: globals.css picks the palette from
    `prefers-color-scheme` for a root that carries no attribute, and an
    attribute written here would answer over every system preference.

    `suppressHydrationWarning` is on the tag, and it is needed. The script below
    sets the attribute before React hydrates, so the DOM carries a value the
    server never rendered, and React 19.2 reports that as a hydration mismatch.
    The prop covers one level — the attributes and the text of `<html>` itself.
    The body and everything under it stay checked, which is where a real
    mismatch would be. This is what next-themes does, for this reason.

    An earlier note here said React reports nothing, and named a measurement as
    the proof. The note was wrong. That measurement ran on port 3320, which is
    the production-build port of this project, and a production build of React
    prints no hydration warning at all, so the clean console proved nothing. The
    error is reproduced and then cleared on `npm run dev`, with a stored dark
    palette against a light system. See .agents/trace/trace-2.jsonl.

    A cookie read on the server would remove the mismatch instead of hiding it.
    It also makes both pages dynamic, and the static prerender is what lets the
    stylesheet answer before any script runs. That is the whole no-flash design,
    so the cookie is not worth a development-only console line.
  */
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/*
          The stored palette, applied before the first paint.

          Both pages prerender as static, so the HTML is the same for everybody
          and nothing on the server can know what this visitor chose. The
          stylesheet answers for the visitor who chose nothing — see the three
          arms at the head of globals.css — and this script answers for the one
          who did.

          It must stay a plain synchronous script in the head. `async`, `defer`
          and `type="module"` all move it after the first paint, which is the
          flash this issue exists to remove. The source is one line in
          src/lib/theme.ts, so the key, the attribute and the two palette names
          come from the same constants the switch reads.
        */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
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
