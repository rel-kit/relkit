/** Derives selected native service imports and immutable generated-server verification fragments.
 * Rendering acquires no SDK; runtime acquisition validates those selected dependencies before readiness.
 */
import type { ApplicationGraph } from "relkit/graph";
import type { RuntimeActivationFingerprint } from "relkit/contracts";

import type { ServerSourceOptions } from "./build-server.types.js";
export type { ServerSourceOptions } from "./build-server.types.js";

/**
 * Derives feature imports and immutable activation checks without acquiring resources.
 * @param graph - Validated declarations that select optional integrations.
 * @param activation - Fingerprint selecting generated artifact checks.
 * @returns Pure source fragments; optional integration dependencies stay feature-gated.
 */
export function serverSourceOptions(
  graph: ApplicationGraph,
  activation: RuntimeActivationFingerprint,
): ServerSourceOptions {
  const serviceCapabilities = graph.nodes
    .filter((node) => node.kind === "service")
    .map((node) => node.capability?.kind);
  const specializedImports = [
    serviceCapabilities.includes("better-auth")
      ? 'import { activateBetterAuthService, generateBetterAuthOpenApi, resolveBetterAuthAccess } from "@relkit/better-auth/drizzle";'
      : undefined,
    serviceCapabilities.includes("database")
      ? 'import * as relkitDatabase from "relkit/database/server";'
      : undefined,
    serviceCapabilities.includes("drizzle")
      ? 'import { activateDrizzleService, databaseEntryConnection } from "@relkit/drizzle/server";'
      : undefined,
  ]
    .filter((value) => value !== undefined)
    .join("\n");
  const jobsManifestImport =
    activation.jobsManifestHash === undefined
      ? ""
      : 'import jobsManifest from "../jobs.manifest.json" with { type: "json" };';
  const jobsManifestVerification =
    activation.jobsManifestHash === undefined
      ? ""
      : 'if (artifactHash(jobsManifest) !== activationFingerprint.jobsManifestHash) throw new Error("Runtime jobs manifest fingerprint verification failed.");';
  return { specializedImports, jobsManifestImport, jobsManifestVerification };
}
