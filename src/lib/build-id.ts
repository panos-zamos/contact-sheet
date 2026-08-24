/**
 * Every caller passes the two values in, and this module never reads
 * `process.env` itself: `next build` inlines only a literal
 * `process.env.NEXT_PUBLIC_...` member expression, and a module that read the
 * environment object would leave the browser with `dev`.
 */
export interface BuildIdentity {
  build: string;
  builtAt: string;
}

export function buildIdentity(id?: string, at?: string): BuildIdentity {
  return { build: id?.trim() || 'dev', builtAt: at?.trim() || '' };
}

export function buildLabel(identity: BuildIdentity): string {
  return identity.builtAt ? `${identity.build} · ${identity.builtAt}` : identity.build;
}
