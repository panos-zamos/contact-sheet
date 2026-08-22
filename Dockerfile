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
# `next build` evaluates the route modules, and opening the database is a side
# effect of importing one. It writes into the build stage and is thrown away.
ENV DATA_DIR=/tmp/build-data
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3003 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data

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
