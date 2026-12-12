/**
 * Decides whether one recorded creation measurement applies to the project being created. Bun
 * evidence matches the release, the template and the Bun major and minor version, for a Bun project
 * created on Bun. Node evidence, recorded by a functional smoke, matches the release, the template
 * and the Node major version, for a project of the package manager it was measured with, created
 * on Node.
 */

import type {
  CreateCapabilityEvidence,
  CreateCapabilityIdentity,
  CreateNodeCapabilityEvidence,
} from "./create-capabilities.types.js";
import type { PackageManagerName } from "./package-manager.js";

/** One recorded measurement, on Bun or on Node. */
export type RecordedCapability = CreateCapabilityEvidence | CreateNodeCapabilityEvidence;

/** Prefix of {@link CreateCapabilityIdentity.bun} when the creator runs on Node. */
const NODE_PREFIX = "node-";

/** Names of the package managers in a diagnostic, with their article. */
const PROJECT_NAMES: Readonly<Record<PackageManagerName, string>> = {
  bun: "a Bun project",
  npm: "an npm project",
  pnpm: "a pnpm project",
};

/**
 * Compares a recorded measurement with the project being created.
 * @param entry - Recorded Bun or Node evidence.
 * @param running - Identity of the running tool; on Node its `bun` field is `node-<version>`.
 * @returns Whether the evidence covers the release, template, package manager and runtime line.
 */
export function applies(entry: RecordedCapability, running: CreateCapabilityIdentity): boolean {
  if (entry.identity.release !== running.release || entry.identity.template !== running.template)
    return false;
  const onNode = running.bun.startsWith(NODE_PREFIX);
  const manager = projectManager(running);
  if ("node" in entry.identity)
    return (
      onNode &&
      manager === (entry.identity.packageManager ?? "npm") &&
      major(entry.identity.node) === major(running.bun.slice(NODE_PREFIX.length))
    );
  return (
    !onNode && manager === "bun" && runtimeLine(entry.identity.bun) === runtimeLine(running.bun)
  );
}

/**
 * Names the project being created and the runtime creating it, for a diagnostic.
 * @param identity - Identity of the running tool.
 * @returns For example `a Bun project created on Bun 1.3` or `an npm project created on Node 24`.
 */
export function runtimeName(identity: CreateCapabilityIdentity): string {
  const runtime = identity.bun.startsWith(NODE_PREFIX)
    ? `Node ${major(identity.bun.slice(NODE_PREFIX.length))}`
    : `Bun ${runtimeLine(identity.bun)}`;
  return `${PROJECT_NAMES[projectManager(identity)]} created on ${runtime}`;
}

/**
 * Reads the project's package manager, or the one a creator on that runtime defaults to.
 * @param identity - Identity of the running tool.
 * @returns The package manager the project is created with.
 */
function projectManager(identity: CreateCapabilityIdentity): PackageManagerName {
  return identity.packageManager ?? (identity.bun.startsWith(NODE_PREFIX) ? "npm" : "bun");
}

/**
 * Drops the patch and any pre-release suffix from a runtime version.
 * @param version - Semantic runtime version.
 * @returns The major.minor release line.
 */
function runtimeLine(version: string): string {
  return version.split(".", 2).join(".");
}

/**
 * Reads the major version of a runtime version.
 * @param version - Semantic runtime version, with or without a leading `v`.
 * @returns The major version.
 */
function major(version: string): string {
  return version.replace(/^v/u, "").split(".", 1)[0]!;
}
