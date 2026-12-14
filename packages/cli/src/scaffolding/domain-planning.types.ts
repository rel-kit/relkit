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

/**
 * Normalized artifact name, source path, descriptor ID, binding and export form.
 */
export interface DomainArtifact {
  readonly name: NormalizedArtifactName;
  readonly path: string;
  readonly id: string;
  /** The `id` the scaffold writes, if any: a map service's durable kinds and event functions. */
  readonly writeId: string | undefined;
  readonly binding: string;
  readonly exportKind: "default" | "named";
}
