/** Describes service-local artifact targets and creation decisions shared by callable, event and job renderers before any source is written. This companion contains the shared planning contracts without executing work. */

import { type NormalizedArtifactName } from "./add-name.js";

import type { DiscoveredService } from "./project-discovery-types.js";

/**
 * Normalized domain identity and optional service used by artifact planning.
 */
export interface DomainTarget {
  readonly domain: NormalizedArtifactName;
  readonly servicePath: string;
  readonly service: DiscoveredService | undefined;
  /** Whether the service is in the name form, so members are listed by name (design D7). */
  readonly nameForm: boolean;
}

/** An `id` a scaffold writes, and why the export name cannot give it. */
export interface WrittenId {
  readonly id: string;
  readonly reason: string;
}

/**
 * Normalized artifact name, source path, descriptor ID, binding and export form.
 */
export interface DomainArtifact {
  readonly name: NormalizedArtifactName;
  readonly path: string;
  readonly id: string;
  /** The `id` the scaffold writes; undefined when the service and the export name give it. */
  readonly writeId: WrittenId | undefined;
  readonly binding: string;
  readonly exportKind: "default" | "named";
}
