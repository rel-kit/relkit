/** Renders selected resource declarations and provider imports as source fragments for the owning service and platform configuration. */

import type { DomainArtifact } from "./domain-planning.js";

/**
 * Renders cache Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param profile - Selected entry key; `default` is not written, since features use it unnamed.
 * @returns Cache descriptor source including schemas and bounded example TTL values.
 */
export function cacheSource(artifact: DomainArtifact, profile: string): string {
  return `import { defineCache } from "relkit/cache";
import { s } from "relkit/schema";

const ${artifact.binding} = defineCache({
  id: "${artifact.id}",${connectionLine(profile)}
  key: s.string().min(1),
  value: s.string(),
  defaultTtlMs: 60_000,
  maxTtlMs: 300_000,
});

export default ${artifact.binding};
`;
}

/**
 * Renders bucket Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param profile - Selected entry key; `default` is not written, since features use it unnamed.
 * @returns Bucket descriptor source including private visibility and example object limits.
 */
export function bucketSource(artifact: DomainArtifact, profile: string): string {
  return `import { defineBucket } from "relkit/buckets";

const ${artifact.binding} = defineBucket({
  id: "${artifact.id}",${connectionLine(profile)}
  visibility: "private",
  maxObjectBytes: 5_000_000,
  allowedContentTypes: ["application/json"],
});

export default ${artifact.binding};
`;
}

/**
 * Renders the `connection` line for an entry other than `default`.
 * @param entry - Selected entry key.
 * @returns The line, or nothing for the entry `default`.
 */
export function connectionLine(entry: string | undefined): string {
  return entry === undefined || entry === "default" ? "" : `\n  connection: "${entry}",`;
}
