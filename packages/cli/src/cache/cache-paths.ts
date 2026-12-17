/** Where each file of `.relkit/cache` lives (design D2). */
import { join } from "node:path";

/** Cache directory relative to the project root. */
export const CACHE_DIRECTORY = ".relkit/cache";

/** The index, relative to the cache directory. */
export const INDEX_FILE = "index.json";

/** Directory of check payloads, relative to the cache directory. */
export const RESULTS_DIRECTORY = "results";

/**
 * Resolves the cache directory of a project.
 * @param projectRoot - Absolute project root.
 * @returns Absolute cache directory.
 */
export function cacheDirectory(projectRoot: string): string {
  return join(projectRoot, CACHE_DIRECTORY);
}

/**
 * Names the payload file of a hash, relative to the cache directory.
 * @param payload - SHA-256 of the payload's bytes.
 * @returns Path such as `results/<sha256>.json`.
 */
export function payloadFile(payload: string): string {
  return `${RESULTS_DIRECTORY}/${payload}.json`;
}

/**
 * The record of durable identities the previous check left (`RELKIT_IDENTITY_MOVED`). A check
 * compares its descriptors against it and then rewrites it, so it is an input of the next check.
 */
export const IDENTITY_RECORD = ".relkit/state/identities.json";

/**
 * Name prefix of the temporary directory a write stages its file in. Not a dot name: the
 * filesystem service's listing skips those, and pruning must find a killed writer's directory.
 */
export const STAGE_PREFIX = "staging-";
