# Deployment

Contact Sheet runs on a DigitalOcean droplet at
[sheet.holisticagency.com](https://sheet.holisticagency.com), beside two other
applications that share the same host.

The droplet **never builds**. It holds 957 MB of memory and no swap, which is
not enough for `next build`. The image is built on a laptop and shipped to the
droplet whole.

It travels over the SSH connection that is already there, not through a
registry. The DigitalOcean registry is on the Starter tier — one repository —
and the `a-apps` stack on the same host already holds two, so it refuses a
third. `docker save | gzip | ssh docker load` needs no subscription and no
second account. The registry path is still in the script, one flag away, for
the day that tier changes.

## One command

```bash
./scripts/deploy.sh
```

That builds the image, ships it over SSH, restarts the container, waits for the
health check, and then asks the public URL which build answers there.

The last step is `scripts/verify-build.sh`. A healthy container is not a
deployed build: `docker inspect` reads the health status and never the body, so
the previous image passes that wait as well as the new one does. The script
reads `NEXT_PUBLIC_BUILD_ID` from the image it ships, reads the `build` field
from `https://sheet.holisticagency.com/api/health`, and stops the deploy when
the two differ. It names both strings when it stops.

| Flag | What it does |
|---|---|
| `--no-build` | Ships the image already built here. |
| `--via registry` | Pushes to `registry.digitalocean.com/holisticagency` and pulls on the droplet instead. Needs a registry tier with room for a third repository. |

## The parts

| Where | What |
|---|---|
| `Dockerfile` | Three stages. The last one carries the standalone server, the client bundles and `public/`, and nothing else. |
| `.dockerignore` | Keeps `.env.local` and `data/` out of the image. Both would otherwise travel to the droplet inside a layer. |
| `deploy/docker-compose.yml` | The droplet service. Joins the network the a-apps stack created. |
| `deploy/.env.example` | The two variables the droplet may set. Copy to `deploy/.env` **on the droplet**. |
| `deploy/Caddyfile.sheet` | The site block to append to `/opt/a-apps/deploy/Caddyfile`. |
| `scripts/deploy.sh` | Build, ship, restart, check. |
| `scripts/visits.sh` | Reads the access log on the droplet and reports arrivals. |

## Try the image here first

The droplet is not the place to find out that the image is wrong. Run the same
image on this machine, the way the droplet runs it, before you deploy:

```bash
docker build -t contact-sheet:preflight .
docker volume create cs-preflight-data
docker run -d --name cs-preflight -p 127.0.0.1:3103:3003 \
  -v cs-preflight-data:/app/data contact-sheet:preflight

curl -s http://127.0.0.1:3103/api/health         # {"ok":true,"build":...,"builtAt":...}
curl -s http://127.0.0.1:3103/ | grep -o '<title>[^<]*</title>'  # Contact Sheet
docker exec cs-preflight node -e \
  "fetch('http://127.0.0.1:3003/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

docker rm -f cs-preflight && docker volume rm cs-preflight-data
docker image rm contact-sheet:preflight
```

Four points matter here:

1. **Tag it `preflight`, never `latest`.** A test build left on `latest` is what
   the next `./scripts/deploy.sh --no-build` ships.
2. **Port 3103, not 3000.** A Next development server holds 3000.
3. **A named volume, not a bind mount.** The image chowns `/app/data` to uid
   1000. An empty named volume takes that ownership from the image, while a host
   directory arrives owned by root and the health check then fails on
   permissions rather than on anything real.
4. **The third check is the compose health check, word for word.** That command,
   and not `curl`, is what makes the droplet call the container healthy.

Measured on 2026-08-23 from commit `0181f88`: the image is **280 MiB**, and
`docker save | gzip -1` is **110 MB** on the wire. The droplet holds 957 MB of
memory and no swap, and `docker load` streams, so the memory is not the
constraint. Disk is.

## Two tags on every deploy

`latest` is what the droplet runs. The short commit hash is the tag you name
when you must go back. Both tags travel in the same archive, so the droplet
already holds the previous commit and a rollback needs no new build:

```bash
IMAGE_TAG=<commit> ./scripts/deploy.sh --no-build
```

`IMAGE_TAG` now reaches the droplet. It did not before: the script honoured the
variable when it built and shipped the image, then started `latest` and reported
a successful deploy. Compose reads the shell environment before it reads `.env`,
so the value on the command line wins over the `IMAGE_TAG=latest` in the droplet
`.env`, and that file stays as it is.

**A tag started this way is not sticky.** The droplet `.env` still pins
`latest`, and nothing on the droplet moves the `latest` tag onto the image you
rolled back to. A later bare `docker compose up -d` in
`/opt/contact-sheet/deploy` therefore returns the site to `latest` without
saying so. After a rollback, either deploy again from the laptop or write the
tag into the droplet `.env` by hand.

The same rollback from the droplet itself, when the laptop is not to hand:

```bash
ssh root@holisticagency.com
cd /opt/contact-sheet/deploy
IMAGE_TAG=<commit> docker compose up -d
```

## Two stacks on one host

The `a-apps` platform runs on the same droplet and owns the Caddy container that
holds ports 80 and 443. Contact Sheet is a separate Compose stack that joins the
network that stack already made. Two rules keep them apart:

1. **The project name is set in the compose file** (`name: contact-sheet`).
   Compose otherwise names a project after its directory, and both stacks live
   in a directory called `deploy`. Sharing a project name is not cosmetic: the
   first deploy ran `docker compose up --remove-orphans`, Compose read the
   a-apps containers as orphans of this project, and deleted all three. The
   site was down for about ninety seconds.
2. **`scripts/deploy.sh` does not pass `--remove-orphans`.** A one service
   stack has no orphan to remove, so the flag can only do harm.

**The Caddy site block now lives in two repositories.**
`/opt/a-apps/deploy/Caddyfile` is the running copy. `deploy/Caddyfile.sheet` here
is the source of truth for the block, and the a-apps repository carries the same
block in its own `deploy/Caddyfile` since commit `2d74a3b`. A deploy of that
repository's Caddyfile no longer takes this site off the internet.

Two copies can still drift apart. Compare them before you change either one. The
a-apps file also holds the apex page and the `/todo` and `/projects` routes, and
it differs from the droplet in one line: the droplet reads `{$DOMAIN:localhost}`
where the repository reads `{$DOMAIN}`.

Two cautions about the a-apps stack, found while deploying and not fixed here:

- Its registry credentials on the droplet have expired. `docker compose pull`
  answers 401, so `up -d` fails unless you add `--pull never`. The images are
  still on the host.
- The DigitalOcean registry is on the Starter tier, which allows one repository
  and holds two, so nothing can be pushed to it at all.

## The access log

Issue #22 asks who arrives. The app cannot answer: `GET /api/nodes` reads the
session and never creates one, so a visitor who opens the sheet and leaves costs
no row and no cookie. The proxy is the one place an arrival is seen.

`deploy/Caddyfile.sheet` therefore switches on an access log for this site alone.
It writes to `/data/sheet-access.log` inside the `deploy_caddy_data` volume, at
5 MiB a file and three files kept, and Caddy takes the same lines out of the
container output — the Docker daemon runs `json-file` with no rotation set, so a
log on stdout would grow without a limit.

Two fields are changed before a line is written. The address is masked to a /24,
and the cookie and the authorisation header are dropped. A masked address cannot
name a person, and the count does not need one. The cost is that two readers
behind one carrier look like one reader.

```bash
./scripts/visits.sh          # the last 14 days
./scripts/visits.sh 90
```

The script counts a page load and not a request, and it counts robots apart. It
parses on the laptop, because the droplet has no jq.

**A deploy of this project cannot undo it.** `scripts/deploy.sh` never touches
Caddy — it builds an image, ships it over SSH and restarts one container. A
deploy of the **a-apps** Caddyfile can, because that file is the running copy.
The block is now identical in all three places, so a copy from either repository
carries the log with it:

| Copy | Where |
|---|---|
| Running | `/opt/a-apps/deploy/Caddyfile` on the droplet |
| Source of truth for the block | `deploy/Caddyfile.sheet` here |
| The other repository | `deploy/Caddyfile` in a-apps |

Compare all three before you change any one of them.

## State

Everything that must survive a new image is in `/opt/contact-sheet/data` on the
droplet: `contact-sheet.sqlite` and one file per stored image. It is a host
directory and not a named volume, so `docker compose down -v` cannot destroy it
and a backup is a `cp`.

The visitor API key is **not** state. Section 6 of the specification keeps it in
memory only, so a restart drops every key and each visitor enters theirs again.
Nothing in this deployment holds a Black Forest Labs key.

## First-time setup on the droplet

Already done. Recorded here because nothing else records it.

```bash
mkdir -p /opt/contact-sheet/deploy /opt/contact-sheet/data
chown -R 1000:1000 /opt/contact-sheet/data     # the container runs as uid 1000
# copy deploy/docker-compose.yml and deploy/.env into /opt/contact-sheet/deploy
```

DNS: `sheet.holisticagency.com` is **its own DigitalOcean zone**, not a `sheet`
record inside `holisticagency.com`. The empty sub-zone already existed, and
DigitalOcean answers from the most specific zone it holds, so a record added in
the parent zone is served by nothing. The A record therefore sits at `@` inside
the `sheet.holisticagency.com` zone. Give it ten minutes before pointing Caddy
at the name: the three DigitalOcean nameservers answer at different times, and a
site block added early starts an ACME attempt that fails and counts against the
rate limit for that hostname.

The Caddy site block was appended to `/opt/a-apps/deploy/Caddyfile`, then:

```bash
docker exec a-apps-caddy caddy validate --config /etc/caddy/Caddyfile
docker exec a-apps-caddy caddy reload   --config /etc/caddy/Caddyfile
```

A reload keeps the certificate the apex already holds and drops no connection.
Recreating the container would do both.

**Edit that file in place.** It is mounted into the container as a single file,
so the container holds the inode and not the path. A `mv` or an `scp` onto the
path gives the host a new file while the container keeps the old one. The reload
above then answers `config is unchanged` and exits 0, and nothing changes. Only a
restart of the container attaches the mount again. To recover without one,
`docker cp` the host file into the container and reload from that copy.

## Checks after a deploy

```bash
curl -s https://sheet.holisticagency.com/api/health   # {"ok":true,"build":...,"builtAt":...}
ssh root@holisticagency.com 'docker logs --tail 40 contact-sheet'
```

`/api/health` opens SQLite on purpose. The part of this image most likely to be
wrong is the native module the standalone output has to carry across from the
build stage, and a check that only proved the port was open would report a
healthy container that cannot store a frame.
