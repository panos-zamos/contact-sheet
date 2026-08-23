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

That builds the image, ships it over SSH, restarts the container and waits for
the health check.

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

## Two tags on every deploy

`latest` is what the droplet runs. The short commit hash is the tag you name
when you must go back:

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
curl -s https://sheet.holisticagency.com/api/health          # {"ok":true}
ssh root@holisticagency.com 'docker logs --tail 40 contact-sheet'
```

`/api/health` opens SQLite on purpose. The part of this image most likely to be
wrong is the native module the standalone output has to carry across from the
build stage, and a check that only proved the port was open would report a
healthy container that cannot store a frame.
