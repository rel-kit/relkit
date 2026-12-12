/**
 * Adds the email and PDF engines a project lacks to its manifest. A package the project already
 * declares keeps its version, so a client and the server's templates render with one React.
 */

import type { EnginePackage } from "./template-engines.js";
import type { ScaffoldManifestMerge } from "./plan-manifest.types.js";

/** The manifest sections an engine package goes into. */
type Sections = Partial<Record<EnginePackage["section"], Record<string, string>>>;

/**
 * Adds every engine package the manifest declares in neither section.
 * @param source - `package.json` as planned so far.
 * @param engines - The packages the command needs.
 * @returns The same bytes when nothing is missing; otherwise the manifest with the missing
 *   packages, each section sorted, and the packages added.
 */
export function mergeEngineDependencies(
  source: string,
  engines: ReadonlyMap<string, EnginePackage>,
): ScaffoldManifestMerge {
  if (engines.size === 0) return { content: source, added: {} };
  const manifest = JSON.parse(source) as Record<string, unknown> & Sections;
  const added: Record<string, string> = {};
  for (const engine of [...engines.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    if (manifest.dependencies?.[engine.name] ?? manifest.devDependencies?.[engine.name]) continue;
    const section = (manifest[engine.section] ??= {});
    section[engine.name] = engine.version;
    added[engine.name] = engine.version;
  }
  if (Object.keys(added).length === 0) return { content: source, added };
  for (const name of ["dependencies", "devDependencies"] as const) {
    const section = manifest[name];
    if (section) manifest[name] = Object.fromEntries(Object.entries(section).sort());
  }
  return { content: `${JSON.stringify(manifest, null, 2)}\n`, added };
}
