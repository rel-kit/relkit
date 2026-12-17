/**
 * Shared data of the cache tests: a stored check that parses with the cache's schema, and an
 * entry for it. The check carries one recorded write and the default tooling configuration.
 */
import { DEFAULT_TOOLING_CONFIG } from "../../src/compiler/config-loader-types.js";
import type { CachedCheck, CacheEntry } from "../../src/cache/cache.types.js";

/**
 * Builds a stored check.
 * @param projectRoot - Root the configuration names.
 * @param marker - Text that makes two checks differ.
 * @returns A check the payload schema accepts.
 */
export function sampleCheck(projectRoot: string, marker = "one"): CachedCheck {
  const outputs = {
    graph: `{"marker":"${marker}"}`,
    manifest: "",
    runtimeActivation: "",
    runtimeIntegrations: "",
    runtimeIntegrationImports: "",
    diagnostics: "[]\n",
    openapi: "",
    client: "",
    contract: "",
    clientContract: "",
    clientRegistry: "",
    clientManifest: "",
  };
  return {
    diagnostics: [],
    outputs,
    graphHash: `sha256:${marker}`,
    config: { ...DEFAULT_TOOLING_CONFIG, projectRoot },
    writes: [{ path: ".relkit/generated/event-registry.d.ts", text: "export {};\n" }],
  };
}

/**
 * Builds an index entry without its payload hash.
 * @param identity - Build identity to record.
 * @returns The entry a store request carries.
 */
export function sampleEntry(identity = "identity-one"): Omit<CacheEntry, "payload"> {
  return {
    identity,
    inputs: "inputs-one",
    environment: { names: [], digest: "environment" },
    files: 3,
  };
}
