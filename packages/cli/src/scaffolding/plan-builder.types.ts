/** Exposes the synchronous planning facade over request-local Effect state; file writes remain deferred until the transaction applies the resulting plan. This companion contains the shared planning contracts without executing work. */

import type { ScaffoldFileOperation, ScaffoldWarning } from "create-relkit/add-types";
import type { DiscoveredArtifact, DiscoveredProfile } from "./project-discovery-types.js";
import type { ScaffoldDependencyName } from "create-relkit/scaffold-catalog";
import type { EnginePackage } from "./template-engines.js";

/** One request's authoritative immutable planning state, held only in its owning Ref. */
export interface PlanBuilderState {
  readonly files: ReadonlyMap<string, ScaffoldFileOperation>;
  readonly dependencies: ReadonlySet<ScaffoldDependencyName>;
  readonly scripts: ReadonlyMap<string, string>;
  readonly warnings: ReadonlyMap<string, ScaffoldWarning>;
  readonly nextSteps: ReadonlySet<string>;
  readonly artifacts: readonly DiscoveredArtifact[];
  readonly profiles: readonly DiscoveredProfile[];
  /** Engine packages; one the project already declares keeps its version. */
  readonly engines: ReadonlyMap<string, EnginePackage>;
  /** Lines the result states beside its changes. */
  readonly notes: ReadonlySet<string>;
}

/** Artifact identity added to the current request's discovery view. */
export interface PlannedArtifactInput {
  readonly domain: string;
  readonly path: string;
  readonly binding: string;
  readonly id: string;
  readonly exportKind?: "default" | "named";
}
