import { defaultCatalog, type CatalogManifest } from "./catalog-manifest.js";

import type { BuildCatalog } from "./build-catalog.types.js";
export type { BuildCatalog } from "./build-catalog.types.js";

/**
 * Validates the root patch registrations, which only the repository itself uses.
 * @param manifest - Root manifest.
 * @returns Exact package-version patch registrations.
 */
export function patchRegistrations(manifest: CatalogManifest): Record<string, string> {
  const existing = manifest.patchedDependencies ?? {};
  if (typeof existing !== "object" || existing === null || Array.isArray(existing))
    throw new Error("patchedDependencies must be an object.");
  const result: Record<string, string> = {};
  for (const [name, path] of Object.entries(existing)) {
    if (typeof path !== "string") throw new Error(`Invalid patch path for ${name}`);
    result[name] = path;
  }
  return result;
}

/**
 * Snapshots shared pins and the stable Effect cohort.
 * @param manifest - Root package manifest containing the default catalog.
 * @returns Metadata ready to embed in published package manifests.
 * @throws When pins diverge or Effect is not stable.
 */
export function buildCatalog(manifest: CatalogManifest): BuildCatalog {
  const dependencies = defaultCatalog(manifest);
  const effectVersion = dependencies.effect;
  if (effectVersion === undefined || !/^\d+\.\d+\.\d+$/.test(effectVersion))
    throw new Error("The default catalog must pin a stable Effect version.");
  for (const [name, version] of Object.entries(dependencies))
    if (name.startsWith("@effect/") && version !== effectVersion)
      throw new Error(`Effect companion version differs: ${name}@${version}`);
  return { dependencies, effectVersion };
}
