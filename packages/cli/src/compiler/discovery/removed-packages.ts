/** Names the replacement of a removed RelKit package when an import of it fails to resolve. */

/** Each removed package, with the sentence that names its replacement. */
export const REMOVED_PACKAGES: Readonly<Record<string, string>> = {
  "@relkit/effect-mq":
    "@relkit/effect-mq and effectMq() are removed. Jobs run on Postgres: database: { default: postgres() }.",
  "@relkit/local":
    "@relkit/local is removed. Jobs and events use database: { default: postgres() }; run `relkit docker` for development services.",
  "@relkit/docker":
    "@relkit/docker and docker() are removed. Write the adapter, such as cache: { default: redis() }, then run `relkit docker` and `docker compose up -d`.",
  "@relkit/aws":
    "@relkit/aws is removed with relkit deploy. Run `relkit docker` for the image files.",
  "@relkit/pulumi":
    "@relkit/pulumi is removed with relkit deploy. Run `relkit docker` for the image files.",
  "@relkit/cloudflare":
    "@relkit/cloudflare is removed with the Cloudflare target. Run `relkit docker` for the image files.",
};

const UNRESOLVED = /Cannot find (?:module|package) ['"](@relkit\/[a-z0-9-]+)(?:\/[^'"]*)?['"]/u;

/**
 * Adds the replacement to a failed import of a removed package.
 * @param message - The runtime's import failure message.
 * @returns The message, followed by the replacement when it names a removed package.
 * @example withRemovedPackageHint("Cannot find module '@relkit/effect-mq' from '<project>'");
 */
export function withRemovedPackageHint(message: string): string {
  const name = UNRESOLVED.exec(message)?.[1];
  const hint = name === undefined ? undefined : REMOVED_PACKAGES[name];
  return hint === undefined ? message : `${message}. ${hint}`;
}
