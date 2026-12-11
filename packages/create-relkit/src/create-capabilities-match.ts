/**
 * Decides whether one recorded creation measurement applies to the running tool. Bun evidence
 * matches the release, the template and the Bun major and minor version; Node evidence, recorded
 * by a functional smoke, matches the release, the template and the Node major version.
 */

import type {
  CreateCapabilityEvidence,
  CreateCapabilityIdentity,
  CreateNodeCapabilityEvidence,
} from "./create-capabilities.types.js";

/** One recorded measurement, on Bun or on Node. */
export type RecordedCapability = CreateCapabilityEvidence | CreateNodeCapabilityEvidence;

/** Prefix of {@link CreateCapabilityIdentity.bun} when the creator runs on Node. */
const NODE_PREFIX = "node-";

/**
 * Compares a recorded measurement with the running tool's identity.
 * @param entry - Recorded Bun or Node evidence.
 * @param running - Identity of the running tool; on Node its `bun` field is `node-<version>`.
 * @returns Whether the evidence covers the running release, template and runtime line.
 */
export function applies(entry: RecordedCapability, running: CreateCapabilityIdentity): boolean {
  if (entry.identity.release !== running.release || entry.identity.template !== running.template)
    return false;
  const onNode = running.bun.startsWith(NODE_PREFIX);
  if ("node" in entry.identity)
    return onNode && major(entry.identity.node) === major(running.bun.slice(NODE_PREFIX.length));
  return !onNode && runtimeLine(entry.identity.bun) === runtimeLine(running.bun);
}

/**
 * Names the running runtime and its compared line for a diagnostic.
 * @param identity - Identity of the running tool.
 * @returns For example `Bun 1.3` or `Node 24.11`.
 */
export function runtimeName(identity: CreateCapabilityIdentity): string {
  return identity.bun.startsWith(NODE_PREFIX)
    ? `Node ${runtimeLine(identity.bun.slice(NODE_PREFIX.length))}`
    : `Bun ${runtimeLine(identity.bun)}`;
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
