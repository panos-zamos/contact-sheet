# Contact Sheet

A workspace for image generation where no version is ever lost. Every prompt,
every edit and every rejection stays on the sheet as a node in a tree.

**Live: <https://sheet.holisticagency.com>**

The server is complete. The interface is not, so what answers at that URL today
is an API and a placeholder page. [`docs/progress.md`](docs/progress.md)
says where the work stands and what happens next.

Built with Black Forest Labs FLUX.2. The visitor brings their own API key, and
the server holds it in memory only — never in the database, never on disk, never
in a log.

## Documentation

| | |
|---|---|
| [`mvp.md`](mvp.md) | The product brief and the acceptance gate |
| [`docs/`](docs/README.md) | Architecture, data model, flows, deployment, and a frontend primer written from a PHP background |
| [`docs/progress.md`](docs/progress.md) | What was built, what the work found, and what is left |
| `.agents/trace/trace-1.jsonl` | Why each commit is what it is |

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 39 cases
```

No environment variable is needed to start.

## Deploy it

```bash
./scripts/deploy.sh
```

Builds here, ships the image over SSH, restarts on the droplet, waits for the
health check. See [`docs/deployment.md`](docs/deployment.md).
