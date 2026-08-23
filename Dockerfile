# syntax=docker/dockerfile:1

# Debian, not Alpine. better-sqlite3 has no prebuilt binary for this Node
# version, so node-gyp compiles it here and the result has to match the libc the
# runner uses. Two Debian stages make that true by construction. Alpine would
# add musl to the same problem for nothing.

FROM node:24-slim AS deps
WORKDIR /app
# node-gyp needs these. They stay in this stage; the image that ships has none.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The build identity. The droplet never builds, so this is the only place the
# values can enter. `next build` inlines every NEXT_PUBLIC_ variable, which puts
# the commit into the served HTML. scripts/deploy.sh passes the same COMMIT_TAG
# it uses for the second image tag. The two ARG lines sit after COPY so that a
# new timestamp rebuilds only the application, never the dependency layer.
ARG BUILD_ID=unknown
ARG BUILT_AT=
ENV NEXT_PUBLIC_BUILD_ID=$BUILD_ID \
    NEXT_PUBLIC_BUILT_AT=$BUILT_AT
# `next build` evaluates the route modules, and opening the database is a side
# effect of importing one. It writes into the build stage and is thrown away.
ENV DATA_DIR=/tmp/build-data
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app
# The same two arguments again. The value is already inlined in the HTML, so
# this pair is the belt to that brace: if a page ever stops prerendering and
# reads the environment at request time, it finds the real commit instead of
# falling back to `dev` in production. Both come from one --build-arg, so the
# two copies cannot disagree.
ARG BUILD_ID=unknown
ARG BUILT_AT=
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3003 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data \
    NEXT_PUBLIC_BUILD_ID=$BUILD_ID \
    NEXT_PUBLIC_BUILT_AT=$BUILT_AT

# Three copies, because standalone output is three parts: the traced server and
# its modules, the client bundles, and whatever is in public/.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# The volume is mounted over this directory. Creating it here means the image
# still starts with no volume, which is how the local check runs.
RUN mkdir -p /app/data/images && chown -R node:node /app/data
USER node

EXPOSE 3003
CMD ["node", "server.js"]
