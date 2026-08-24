/**
 * The build identity, in one place.
 *
 * Two strings enter the image as Docker build arguments and leave the Dockerfile
 * as `NEXT_PUBLIC_BUILD_ID` and `NEXT_PUBLIC_BUILT_AT`. The droplet never
 * builds, so that pair is the only moment a commit can reach the running site.
 * `scripts/deploy.sh` passes the same COMMIT_TAG it uses for the second image
 * tag, which means the badge, the meta tag, the health answer and the tag can
 * never disagree.
 *
 * Three callers read the pair — the root layout for the badge and the `build`
 * meta tag, and `/api/health` for the deploy check. The fallback and the label
 * format live here so that the four places quote one rule.
 *
 * Every caller passes the two values in. It never reads `process.env` itself,
 * and that is deliberate: `next build` inlines only a literal
 * `process.env.NEXT_PUBLIC_...` member expression. A module that read the whole
 * environment object would break the inlining and leave the browser with `dev`.
 */

/** What the image says about itself. Both fields are always strings. */
export interface BuildIdentity {
  /** The short commit that made the image, with `-dirty` when the working tree
   *  was not clean. `dev` when nothing was baked in, which is `npm run dev`. */
  build: string;
  /** When the image was made, as `2026-08-23T19:39Z`, or empty when unknown. */
  builtAt: string;
}

/**
 * Read the pair that the image carries.
 *
 * An absent value and an empty value mean the same thing — no identity was
 * baked in — so both fall back. A value is trimmed first, because a build
 * argument that arrives as a single space is not an identity either.
 */
export function buildIdentity(id?: string, at?: string): BuildIdentity {
  return { build: id?.trim() || 'dev', builtAt: at?.trim() || '' };
}

/**
 * One line for a reader — the badge in the corner and the `build` meta tag.
 *
 * The timestamp only joins when there is one, so a development page reads `dev`
 * and never `dev · `.
 */
export function buildLabel(identity: BuildIdentity): string {
  return identity.builtAt ? `${identity.build} · ${identity.builtAt}` : identity.build;
}
