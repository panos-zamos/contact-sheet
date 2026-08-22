# Deployment

Contact Sheet runs on a DigitalOcean droplet at
[sheet.holisticagency.com](https://sheet.holisticagency.com), beside two other
applications that share the same host.

The droplet **pulls, it never builds**. It holds 957 MB of memory and no swap,
which is not enough for `next build`. The image is built on a laptop, pushed to
the DigitalOcean registry, and pulled on the droplet. This is the same shape the
`a-apps` platform on the same host uses, and the scripts follow theirs.

## One command

```bash
./scripts/deploy.sh
```

That builds the image, pushes two tags, connects to the droplet, pulls, restarts
the container, and waits for the health check. Use `--no-build` to deploy a tag
that is already in the registry.

## The parts

| Where | What |
|---|---|
| `Dockerfile` | Three stages. The last one carries the standalone server, the client bundles and `public/`, and nothing else. |
| `.dockerignore` | Keeps `.env.local` and `data/` out of the image. Both would otherwise reach the registry. |
| `deploy/docker-compose.yml` | The droplet service. Joins the network the a-apps stack created. |
| `deploy/.env.example` | The two variables the droplet needs. Copy to `deploy/.env` **on the droplet**. |
| `deploy/Caddyfile.sheet` | The site block to append to `/opt/a-apps/deploy/Caddyfile`. |
| `scripts/publish-image.sh` | Build and push. |
| `scripts/deploy.sh` | Publish, then pull on the droplet. |

## Two tags on every push

`latest` is what the droplet pulls. The short commit hash is the tag you name
when you must go back:

```bash
ssh root@holisticagency.com
cd /opt/contact-sheet/deploy
IMAGE_TAG=<commit> docker compose up -d
```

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

The Caddy site block was appended to `/opt/a-apps/deploy/Caddyfile`, then:

```bash
docker exec a-apps-caddy caddy validate --config /etc/caddy/Caddyfile
docker exec a-apps-caddy caddy reload   --config /etc/caddy/Caddyfile
```

A reload keeps the certificate the apex already holds and drops no connection.
Recreating the container would do both.

## Checks after a deploy

```bash
curl -s https://sheet.holisticagency.com/api/health          # {"ok":true}
ssh root@holisticagency.com 'docker logs --tail 40 contact-sheet'
```

`/api/health` opens SQLite on purpose. The part of this image most likely to be
wrong is the native module the standalone output has to carry across from the
build stage, and a check that only proved the port was open would report a
healthy container that cannot store a frame.
