/** Builds provider profile source definitions and their imports from the selected backend so generated configuration has one explicit integration owner. */

import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";

import { providerDefinitions, type ProviderDefinition } from "./provider-planning-definitions.js";

/**
 * Reexports the shared pure provider constructors used by entry selection.
 */
export const { awsDefinition, connectedCloudflare, entryDefinition } = providerDefinitions;

/**
 * Selects the entry definition for a requested feature kind: Postgres for jobs and events, Redis
 * for caches and S3 for buckets, each reading its variables by key.
 * @param capability - Requested feature kind.
 * @param options - Explicit request options or declared prompt choices.
 * @returns The entry definition; a removed or unsupported choice raises a usage error.
 */
export function definitionFor(
  capability: ProviderCapability,
  options: EnsureProfileOptions,
): ProviderDefinition {
  if (options.source === "docker")
    usage(
      "docker() is removed: the entry connects to your services; run `relkit docker` for development services.",
    );
  if (capability === "event" || capability === "job") {
    if (options.provider !== undefined && options.provider !== "postgres")
      usage(
        `Local providers are removed: ${capability === "job" ? "jobs" : "events"} run on a Postgres database entry (--provider postgres).`,
      );
    return entryDefinition("postgres");
  }
  if (capability === "cache") return cacheDefinition(options);
  return bucketDefinition(options);
}

/**
 * Selects the cache entry: Redis by default, or Cloudflare KV.
 * @param options - Explicit request options or declared prompt choices.
 * @returns The Redis or Cloudflare KV definition; unsupported pairings raise usage errors.
 */
export function cacheDefinition(options: EnsureProfileOptions): ProviderDefinition {
  const provider = options.provider ?? "redis";
  if (provider === "cloudflare-kv") {
    if (options.source !== "connected") usage("Cloudflare KV supports only --source connected.");
    return connectedCloudflare("kv");
  }
  if (options.source === "aws") return awsDefinition("redis", 'aws(redis(), { engine: "valkey" })');
  return entryDefinition("redis");
}

/**
 * Selects the storage entry: S3 by default, or Cloudflare R2.
 * @param options - Explicit request options or declared prompt choices.
 * @returns The S3 or Cloudflare R2 definition; unsupported pairings raise usage errors.
 */
export function bucketDefinition(options: EnsureProfileOptions): ProviderDefinition {
  const provider = options.provider ?? "s3";
  if (provider === "cloudflare-r2") {
    if (options.source !== "connected") usage("Cloudflare R2 supports only --source connected.");
    return connectedCloudflare("r2");
  }
  if (options.source === "aws") return awsDefinition("s3", "aws(s3(), { versioning: true })");
  return entryDefinition("s3");
}

/**
 * Rejects unsupported or incomplete scaffold arguments.
 * @param message - Diagnostic explaining the unsupported arguments.
 * @returns No value; throws AddScaffoldError with RELKIT_ADD_USAGE.
 */
export function usage(message: string): never {
  throw new AddScaffoldError(ADD_FAILURE_CODES.usage, message);
}

/**
 * Checks whether a discovered entry matches the requested entry function.
 * @param existing - Existing authored entry function.
 * @param requested - Requested entry function.
 * @returns Whether the entry functions match.
 */
export function sameProviderAdapter(existing: string, requested: string): boolean {
  return existing === requested;
}

import type { ProviderCapability, EnsureProfileOptions } from "./provider-planning.types.js";
