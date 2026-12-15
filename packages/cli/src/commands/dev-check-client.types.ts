/** Contracts of the warm development checker client. */
import type { ChildProcess } from "node:child_process";
import type { Effect } from "effect";
import type { CliAdapterError } from "../cli-errors.js";
import type { CheckResult } from "./check-result.js";
import type {
  DevCheckMessage,
  DevCheckRequest,
  DevCheckSeed,
  DevCheckSeedMessage,
} from "./dev-check.types.js";

/** Session-owned warm checker. */
export interface DevChecker {
  /**
   * Checks the project in the warm worker, starting it on first use.
   * @param request - Project root and generation identity.
   * @returns The check result; transport and worker failures are typed.
   */
  readonly check: (request: DevCheckRequest) => Effect.Effect<CheckResult, CliAdapterError>;
  /**
   * Keeps a cached start's seed for the worker's first start (design D6).
   * @param seed - Stored evaluator output, watch index and input hashes.
   * @returns Completion.
   */
  readonly prime: (seed: DevCheckSeed) => Effect.Effect<void>;
  /**
   * Starts the worker now, seeded when a seed is kept, so a later check does not wait for it.
   * @param projectRoot - Project root.
   * @returns Completion once the worker answered its seed.
   */
  readonly warm: (projectRoot: string) => Effect.Effect<void, CliAdapterError>;
  /** @returns Candidates the warm evaluator imported again for the last check. */
  readonly reimported: () => readonly string[];
  /** Kills the worker group and waits for it. */
  readonly close: Effect.Effect<void>;
}

/** A running worker process. */
export interface DevCheckerWorker {
  readonly root: string;
  readonly child: ChildProcess;
  /** Whether the worker leads its own process group. */
  readonly grouped: boolean;
  exited: boolean;
  /**
   * Sends one request and waits for the response with the same ID.
   * @param message - Correlated request.
   * @returns The raw response, validated by the caller.
   */
  readonly request: (message: DevCheckMessage | DevCheckSeedMessage) => Promise<object>;
}
