/**
 * The keys that sign the causal token (Labs). The application's key comes from
 * `RELKIT_CAUSAL_SECRET`, and `RELKIT_CAUSAL_SECRET_PREVIOUS` holds the key before a rotation, so
 * tokens signed with it are still accepted. Without a key the process makes its own: enough for
 * development, where one process serves every request. In production an entry with replicas
 * refuses to open without a key, because servers that do not share one drop each other's tokens.
 * @experimental Labs: read replicas can change in any release.
 */
import { databaseError } from "./database-errors.js";

/** The keys a server signs and checks causal tokens with. */
export interface CausalKeys {
  /** Signs new tokens and checks received ones. */
  readonly current: CryptoKey;
  /** The key before a rotation; checks received tokens only. */
  readonly previous?: CryptoKey;
}

/** The secrets of the environment. An empty value counts as unset. */
export interface CausalSecrets {
  /** `RELKIT_CAUSAL_SECRET`. */
  readonly secret?: string | undefined;
  /** `RELKIT_CAUSAL_SECRET_PREVIOUS`. */
  readonly previous?: string | undefined;
}

const ALGORITHM = { name: "HMAC", hash: "SHA-256" } as const;

/**
 * Imports the signing keys.
 * @param secrets - The configured secrets.
 * @returns The keys; the current one is random for this process when no secret is set.
 */
export async function causalKeys(secrets: CausalSecrets = {}): Promise<CausalKeys> {
  const current = await importKey(secrets.secret);
  const previous = await importKey(secrets.previous);
  return Object.freeze({
    current:
      current ??
      (await crypto.subtle.importKey(
        "raw",
        crypto.getRandomValues(new Uint8Array(32)),
        ALGORITHM,
        false,
        ["sign", "verify"],
      )),
    ...(previous === undefined ? {} : { previous }),
  });
}

/**
 * Refuses an entry with replicas when production has no causal key.
 * @param entry - The entry's key.
 * @param replicas - How many replicas it names.
 * @param required - Whether the server runs in production without `RELKIT_CAUSAL_SECRET`.
 * @throws DatabaseError `RELKIT_DB_CAUSAL_SECRET` for replicas without a key in production.
 */
export function assertCausalSecret(
  entry: string,
  replicas: number,
  required: boolean | undefined,
): void {
  if (required !== true || replicas === 0) return;
  throw databaseError(
    "RELKIT_DB_CAUSAL_SECRET",
    `database.${entry} has read replicas and RELKIT_CAUSAL_SECRET is not set; set it to the same random value on every server`,
  );
}

/**
 * Imports one secret as an HMAC-SHA256 key.
 * @param secret - The secret text.
 * @returns The key, or undefined for an unset or empty secret.
 */
async function importKey(secret: string | undefined): Promise<CryptoKey | undefined> {
  if (secret === undefined || secret === "") return undefined;
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), ALGORITHM, false, [
    "sign",
    "verify",
  ]);
}
