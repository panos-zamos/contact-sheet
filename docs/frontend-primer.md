# Frontend primer

For a backend developer who has not written React or Next.js. It covers only
the ideas this project uses, and it uses this project's own code as the example.

Today the repository holds exactly one React file — `src/lib/elapsed.ts`. Every
screen in spec section 9 is still a design board. So read this as preparation
for the part that comes next, and as an explanation of the one hook that exists.

> **🐘 From PHP — the one idea that changes everything**
>
> A PHP request builds a string of HTML and dies. Nothing survives it. A React
> page is a program that keeps running in the browser after the HTML arrives. It
> holds state in memory, it reacts to events, and it redraws parts of the page
> without a new request. The server and that running program are two different
> places, and most confusion comes from forgetting which one you are in.

---

## 1. Next.js in one page

Next.js is three things in one package: a server framework, a router driven by
the file layout, and a build tool for the browser code.

**The router is the directory tree.** Files under `src/app/` become URLs.

| File in this project | Becomes | Kind |
|---|---|---|
| `src/app/page.tsx` | `/` | A page |
| `src/app/layout.tsx` | wraps every page | A layout |
| `src/app/api/nodes/route.ts` | `/api/nodes` | A route handler |
| `src/app/api/nodes/[id]/stream/route.ts` | `/api/nodes/{anything}/stream` | A route handler |
| `src/app/i/[imageId]/route.ts` | `/i/{anything}` | A route handler |

Square brackets mark a dynamic segment. `[id]` catches any value and gives it to
the handler.

**A `route.ts` is a controller.** It exports one function per HTTP method, and
each one takes a `Request` and returns a `Response`. These are the standard web
objects, not a framework invention.

```ts
export async function GET() { ... }
export async function POST(request: Request) { ... }
```

**A `page.tsx` is a view.** It exports a function that returns markup.

> **🐘 From PHP — the routing table**
>
> There is no routes file to edit and no rewrite rule to write. Creating the
> directory creates the route. Deleting the file deletes the route.

### Version matters here

This project runs Next.js 16, and Next changes fast. Two things in this codebase
are Next 16 shapes that older tutorials get wrong:

1. **Dynamic parameters are a promise.** You must await them.

   ```ts
   export async function GET(_req: Request, ctx: RouteContext<'/i/[imageId]'>) {
     const { imageId } = await ctx.params;
   ```

   `RouteContext<'/i/[imageId]'>` is generated from the route literal, so the
   type of `imageId` comes from the file path itself.

2. **`cookies()` is async too.** `src/lib/session.ts` awaits it.

`node_modules/next/dist/docs/` holds 444 documentation files that match the
installed version exactly. `AGENTS.md` in the repository root points at them.
Read those rather than a blog post.

---

## 2. Server or browser — the split that matters

By default, a component in the App Router runs **on the server only**. It never
reaches the browser. It can read the database directly, and it can read a secret.

A component that needs state, an event handler or a timer must run in the
browser. You mark it with a string at the top of the file:

```tsx
'use client';
```

That marker puts the file, and everything it imports, into the browser bundle.

> **🐘 From PHP — what `'use client'` really costs**
>
> Anything in a client file is shipped to the visitor and can be read by them.
> Never import a server module into a client file. In this project that means
> `db.ts`, `session.ts`, `bfl.ts`, `store.ts` and `poller.ts` must never be
> imported by a component marked `'use client'`. The visitor's API key lives in
> that server memory.

No file in this repository carries the marker yet. `src/lib/elapsed.ts` will
need one, or it will need to be imported only by a file that has one.

```mermaid
flowchart LR
    subgraph s["Server only"]
        db["db.ts"]
        sess["session.ts"]
        bflm["bfl.ts"]
        poll["poller.ts"]
        routes["route.ts files"]
    end
    subgraph both["Runs on both — planned"]
        page["page.tsx"]
    end
    subgraph c["Browser only — planned"]
        sheet["Sheet.tsx 'use client'"]
        stage["Stage.tsx 'use client'"]
        bar["Bar.tsx 'use client'"]
        el["elapsed.ts"]
    end
    routes --> db
    routes --> sess
    routes --> poll
    sheet -.->|"fetch and EventSource"| routes
    sheet --> el

    classDef planned stroke-dasharray: 6 4,color:#888
    class page,sheet,stage,bar planned
```

The dashed boxes do not exist yet. The arrow from the sheet to the routes is an
HTTP call, not an import. That is the only way browser code reaches the server.

---

## 3. React, only the parts this app needs

**A component is a function that returns markup.** It takes one argument, called
props, which is an object of values passed in by the parent.

```tsx
function NodeCard({ node, selected }: { node: NodeRow; selected: boolean }) {
  return <div className={selected ? 'ring-2' : ''}>{node.prompt}</div>;
}
```

The markup is JSX. It looks like HTML with two differences that catch everyone:
the attribute is `className`, not `class`, and `{ }` drops a JavaScript value in.

**State is a value the component remembers between redraws.**

```tsx
const [selectedId, setSelectedId] = useState<string | null>(null);
```

`useState` returns the current value and a function to change it. Calling the
setter tells React to run the component function again and update the page.

> **🐘 From PHP — the component function runs many times**
>
> This is the biggest adjustment. A component function is not a constructor and
> not a one-shot template. React calls it again on every state change, many
> times a second in this app. Anything you write directly in the body runs every
> time. So a component body must be pure: no fetch, no timer, no `Date.now()`.
> Those go in `useEffect`.

**`useEffect` runs code after the redraw, not during it.**

```tsx
useEffect(() => {
  const timer = setInterval(read, 100);
  return () => { clearInterval(timer); };   // cleanup
}, [startedAt, running]);
```

Three parts, and all three matter:

1. The function runs after React updates the page.
2. The returned function is the cleanup. React runs it before the effect runs
   again, and when the component leaves the page. Forgetting it leaks timers and
   connections.
3. The array is the dependency list. The effect runs again only when one of
   those values changes.

**Keys.** When you draw a list, give each item a `key` that is stable and
unique. Use `node.id`. Never the array index. See
[data-model.md](data-model.md) section 3 for what goes wrong.

---

## 4. Talking to your own server

Two mechanisms, and this app uses both.

**`fetch` for a normal request.**

```tsx
const res = await fetch('/api/nodes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ prompt, parentId }),
});
const { node } = await res.json();
```

The session cookie goes automatically, because it is the same origin.

**`EventSource` for the stream.**

```tsx
useEffect(() => {
  const es = new EventSource(`/api/nodes/${nodeId}/stream`);
  es.addEventListener('state',  (e) => setNode(JSON.parse(e.data)));
  es.addEventListener('status', (e) => setStatus(JSON.parse(e.data)));
  es.addEventListener('done',   (e) => { setNode(JSON.parse(e.data)); es.close(); });
  es.addEventListener('failed', (e) => { setFailed(JSON.parse(e.data)); es.close(); });
  return () => { es.close(); };
}, [nodeId]);
```

The event names on the left are the ones the server writes in
`src/app/api/nodes/[id]/stream/route.ts`.

> **🐘 From PHP — an open connection is a resource you own**
>
> `EventSource` reconnects on its own when the connection drops, which is
> usually what you want and is sometimes not. Always close it in the cleanup.
> An SSE stream that is never closed holds a server worker listener alive and a
> browser connection with it. The browser allows only about six connections per
> origin over HTTP/1.1, so a sheet with many open frames can lock itself out.

---

## 5. The one hook that exists: `useElapsed`

`src/lib/elapsed.ts` is worth reading line by line. The hook is about twenty
lines, and it answers five separate problems.

**Why it exists.** `flux-2-pro` reports no progress. The elapsed time is
therefore the only honest moving thing a running card can show.

**Why the browser counts it.** A number driven by server events would step every
500 ms and stand still between the steps. It has to move at ten frames a second
to look alive.

**Why the server still owns the clock.** A browser clock can be minutes wrong,
so `Date.now() - node.created_at` is not safe. Every status event carries
`elapsedMs`, measured on the server. The browser turns that into a local start
time and counts from there:

```ts
export function startedAtFromServer(elapsedMs: number, now = Date.now()): number {
  return now - elapsedMs;
}
```

**Why the state holds the current time and not the difference.** A frame that
changes its anchor needs no reset, and the reading stays right either way.

**Why it starts at zero.**

```ts
const [now, setNow] = useState(0);
```

This is the subtle one, and it is a React trap with a name.

> **🐘 From PHP — hydration**
>
> Next.js renders the page to HTML on the server first, so the visitor sees
> content before any JavaScript runs. React then takes over that HTML in the
> browser — that step is called hydration. React compares what it would draw
> against what the server already sent. If the two differ, it reports a
> hydration error and may redraw the whole tree.
>
> `useState(() => Date.now())` differs by definition. The server reads its
> clock, the browser reads a different clock a moment later, and the two never
> match. Starting at zero makes both sides agree on the first paint, and the
> first timer tick a few milliseconds later fills in the real value.

**The `!running` branch takes one last reading.** Without it, a frame that just
finished would freeze showing the time from up to 100 ms before it stopped.

---

## 6. Tailwind, briefly

Tailwind 4 is the styling. There is no stylesheet to edit. You write the style
as class names on the element:

```tsx
<div className="flex items-center gap-2 rounded border border-zinc-300 p-2">
```

`src/app/globals.css` holds the palette as CSS custom properties and imports
Tailwind. It is still the scaffold file. The design boards define one accent
colour and a light and a dark palette, and both belong there, defined once.

Two rules from spec section 9 that the components must honour:

- State is shown by a word and a shape, never by colour alone.
- Nothing moves that is not reporting real progress.

---

## 7. What to build, in order

The server is finished and the interface is not. A sensible order, each step
giving something visible:

1. **Replace the scaffold.** `layout.tsx` still says "Create Next App", and
   `page.tsx` is the Next.js welcome screen.
2. **Key entry.** Post to `/api/session/key`, show the credit balance, keep the
   value in a state variable and never in `localStorage`.
3. **The bar.** A prompt field and a button that posts to `/api/nodes`.
4. **One frame.** Open an `EventSource`, show the status word and the elapsed
   time, then the image from `/i/{imageId}` when `done` arrives.
5. **The sheet.** `GET /api/nodes`, build the tree in one pass, and open a
   stream for every node that is not terminal. See [flows.md](flows.md)
   section 5 — this step is where a reload either works or does not.
6. **Selection and the stage.** The selected node, its prompt, its seed, its
   cost, and the typed prompt beside the run prompt when the two differ.
7. **`Generate`, `Start a new frame` and `Vary this`.** All three post to
   `/api/nodes`. Generate sends `parentId` and makes a child. Start a new frame
   sends the same typed text with no parent. Vary sends the frame's own prompt
   with no seed and the frame's **parent**, so the server picks a new seed and
   the result is a sibling.
8. **The state cards.** Five terminal states, each with the right words. The two
   moderation cards must look as calm as a stored frame.
9. **Keyboard and screen reader.** The tree shape decision drives this. An
   indented outline maps onto `role="tree"` almost for free. A top-down tree
   does not.

Two choices block real work here, and both are open. See the Undecided rows in
[README.md](README.md).
