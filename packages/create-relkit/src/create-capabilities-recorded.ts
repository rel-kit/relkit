/**
 * The combinations CI recorded for this release, as versioning writes them: complete fresh and
 * restart measurements on Bun, and functional smokes on Node. Versioning rewrites only this file,
 * so the public declarations in `create-capabilities.ts` keep their lines whatever it records.
 */

import type {
  CreateCapabilityEvidence,
  CreateNodeCapabilityEvidence,
} from "./create-capabilities.types.js";

/** Combinations measured on Bun: 20 fresh and 20 restart starts each. */
export const entries: readonly CreateCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.0.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "ccab3d3c37e78d90c6e2c6be823cb58b92e06e5455df7c593bc35660ffc32d6c",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "55d3c88578e7a4dec62367e51d9ceb800b87c2c25f67cdcc93605963038c2bd0",
    freshEvidence: "create-capabilities/1.0.0/fresh.json",
    restartEvidence: "create-capabilities/1.0.0/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([]);
