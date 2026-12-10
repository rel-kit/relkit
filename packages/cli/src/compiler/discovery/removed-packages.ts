/** Names the replacement of a removed RelKit package when an import of it fails to resolve. */

/** Each removed package, with the sentence that names its replacement. */
export const REMOVED_PACKAGES: Readonly<Record<string, string>> = {
  "@relkit/drizzle":
    "@relkit/drizzle is removed. Declare entities with defineEntity and the service with defineDatabase from relkit/database.",
  "@relkit/effect-mq":
    "@relkit/effect-mq and effectMq() are removed. Jobs run on Postgres: database: { default: postgres() }.",
  "@relkit/local":
    "@relkit/local is removed. Jobs and events use database: { default: postgres() }, channels and agent state cache: { default: redis() } from @relkit/redis; run `relkit docker` for development services.",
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

/** The RelKit packages that carry a database driver, by the entry function they export. */
const DATABASE_DRIVERS: ReadonlySet<string> = new Set([
  "@relkit/postgres",
  "@relkit/mysql",
  "@relkit/mongodb",
]);

/**
 * Names the driver package of a `database` entry whose import failed to resolve.
 * @param message - The runtime's import failure message.
 * @returns The package, such as `@relkit/mysql`, or undefined for any other failure.
 * @example missingDatabaseDriver("Cannot find module '@relkit/mysql'"); // "@relkit/mysql"
 */
export function missingDatabaseDriver(message: string): string | undefined {
  const name = UNRESOLVED.exec(message)?.[1];
  return name !== undefined && DATABASE_DRIVERS.has(name) ? name : undefined;
}
