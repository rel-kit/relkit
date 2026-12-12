/** Describes exact creation tuples and their recorded package, tool and template evidence identities. */

import type { CreateOptions } from "./options.js";
import type { PackageManagerName } from "./package-manager.js";

/** Complete public creation combination. */
export interface CreateCapabilityTuple {
  /** Authored starter selected by the public CLI. */
  readonly template: CreateOptions["template"];
  /** Whether the starter's example sources are retained. */
  readonly examples: boolean;
}

/** Release, template and runtime major.minor must match the running tool for a tuple to count as tested. */
export interface CreateCapabilityIdentity {
  /** Exact first-party release version. */
  readonly release: string;
  /** Pinned native Bun version. */
  readonly bun: string;
  /** Exact TypeScript package version. */
  readonly typescript: string;
  /** SHA-256 of the complete tool dependency catalog. */
  readonly packageCatalogDigest: string;
  /** Exact source template directory identity. */
  readonly template: string;
  /** Prepared-input snapshot protocol version. */
  readonly snapshotProtocol: number;
  /**
   * Package manager of the project being created. Bun evidence applies only to a Bun project, and
   * Node evidence only to a project of the manager it was measured with. When it is missing, a
   * creator on Bun is taken to create a Bun project and a creator on Node an npm project.
   */
  readonly packageManager?: PackageManagerName;
}

/** Offered tuple backed by complete fresh and restart measurements for its template bytes. */
export interface CreateCapabilityEvidence extends CreateCapabilityTuple {
  /** Exact tool and package catalog identity measured by the recorded certification host. */
  readonly identity: CreateCapabilityIdentity;
  /** SHA-256 over ordered template paths and their complete bytes. */
  readonly templateDigest: string;
  /** Complete 20-attempt fresh report, relative to the release's evidence reports. */
  readonly freshEvidence: string;
  /** Complete 20-attempt restart report, relative to the release's evidence reports. */
  readonly restartEvidence: string;
}

/** Release, template and Node version of a functional creation smoke on Node. */
export interface CreateNodeCapabilityIdentity {
  /** Exact first-party release version. */
  readonly release: string;
  /** Exact Node version the smoke ran on; creation matches its major version. */
  readonly node: string;
  /** Exact source template directory identity. */
  readonly template: string;
  /** Package manager the smoke created and ran the project with; missing means npm. */
  readonly packageManager?: PackageManagerName;
}

/** Combination a functional smoke created and ran on Node with no Bun, and the steps that passed. */
export interface CreateNodeCapabilityEvidence extends CreateCapabilityTuple {
  /** Release, template and Node version the smoke ran. */
  readonly identity: CreateNodeCapabilityIdentity;
  /** SHA-256 over ordered template paths and their complete bytes. */
  readonly templateDigest: string;
  /** Smoke steps that passed, in order; a step that did not run is not listed. */
  readonly steps: readonly string[];
  /** Smoke report, relative to the release's evidence reports. */
  readonly smokeEvidence: string;
}

/** Unresolved interactive choices used only to filter certified complete tuples. */
export type PartialCreateCapability = Readonly<{
  /** Optional starter choice. */
  template?: string;
  /** Optional example choice. */
  examples?: boolean;
  /** Optional package manager choice; the invoking one when unset. */
  packageManager?: PackageManagerName | undefined;
}>;

/** Coded notice that creation continues with a combination CI has not measured. */
export interface CreateCapabilityWarning {
  /** Stable diagnostic code. */
  readonly code: "RELKIT_CREATE_UNTESTED";
  /** One-line explanation with the next step. */
  readonly message: string;
  /** Docs page explaining the warning. */
  readonly docs: string;
}
