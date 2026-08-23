/*
  The shell. Slice 1 draws the ground, the panel and the accent, and nothing
  acts yet. The five-column browser of design/miller-columns.html replaces this
  block in slice 4, so nothing here claims a header or a chrome bar that the
  drawn frame does not have.
*/
export default function Home() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-8 py-16">
      <section className="relative w-full max-w-xl border border-line bg-panel px-10 py-11">
        {/* the corner notch of a selected frame, drawn here as the one accent mark */}
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 h-0 w-0 border-t-[14px] border-r-[14px] border-t-accent border-r-transparent"
        />

        <h1 className="text-2xl font-semibold tracking-tight">Contact Sheet</h1>

        <p className="mt-4 max-w-md leading-relaxed text-dim">
          A workspace for image generation where no version is ever lost. Every
          prompt, every edit and every rejection stays on the sheet as a frame
          in a tree.
        </p>

        <p className="mt-9 border-t border-line pt-5 font-mono text-xs leading-relaxed tracking-[0.06em] text-faint">
          The server is complete and the interface is not. This page is the
          shell it is built into.
        </p>
      </section>
    </main>
  );
}
