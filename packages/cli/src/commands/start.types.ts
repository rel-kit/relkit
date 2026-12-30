import type { RuntimeProcesses, RuntimeSubprocess } from "relkit/runtime";
import type { Effect, Scope } from "effect";
import type { CliAdapterError } from "../cli-errors.js";
import type { ServerOutput } from "./start-output.js";
import type { CliIo } from "../main-support-types.js";

/** Existing production-start options, including native adapter overrides. */
export interface StartOptions {
  readonly projectRoot?: string;
  readonly buildDirectory?: string;
  readonly hostname?: string;
  readonly port?: number;
  readonly healthTimeoutMs?: number;
  /** Milliseconds before a server that is asked to stop is killed; its own drain timeout and a margin by default. */
  readonly stopTimeoutMs?: number;
  readonly environment?: Readonly<Record<string, string | undefined>>;
  readonly signal?: AbortSignal;
  readonly fetch?: typeof fetch;
  readonly spawn?: RuntimeProcesses["spawn"];
  /** Line sinks for the server's own output; without them its output is discarded. */
  readonly output?: CliIo;
}

/** Caller-owned production handle; stop settles process and response drains exactly once. */
export interface StartedProject {
  readonly projectRoot: string;
  readonly buildDirectory: string;
  readonly hostname: string;
  readonly port: number;
  readonly process: RuntimeSubprocess;
  readonly exited: Promise<number>;
  readonly stop: () => Promise<void>;
}

/** Scoped domain handle: native ownership stays with the supplied lifetime scope. */
export interface ScopedStartedProject extends Omit<StartedProject, "stop"> {
  /** The end of what the server printed, which explains an exit nobody asked for. */
  readonly settledOutput: Effect.Effect<ServerOutput>;
  /**
   * Stops the owned child and waits for its readers.
   * @returns A lazy idempotent stop; its completion is shared with every caller.
   */
  readonly stopEffect: Effect.Effect<void, CliAdapterError>;
}

/** Production-start authority, acquired from built-artifact and native capabilities. */
export interface StartOperations {
  /**
   * Starts and awaits readiness in the caller's explicit scope.
   * @param options - Build, bind and native policy.
   * @returns A handle requiring Scope; closure stops resources before the owner settles.
   */
  readonly start: (
    options: StartOptions,
  ) => Effect.Effect<ScopedStartedProject, CliAdapterError, Scope.Scope>;
}

/** Native startup identity supplied to the child-process capability. */
export interface StartProcessRequest {
  readonly command: readonly string[];
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
  readonly stopTimeoutMs: number;
  /** Line sinks for the child's stdout and stderr; absent sinks discard the output. */
  readonly output?: CliIo;
}

/** Native process boundary with physical pipe and child settlement. */
export interface StartProcessOperations {
  /**
   * Acquires a process and installs cleanup before publishing the handle.
   * @param request - Literal command and environment.
   * @returns Owned child plus shared stop, requiring caller lifetime Scope.
   */
  readonly spawn: (request: StartProcessRequest) => Effect.Effect<
    {
      readonly child: RuntimeSubprocess;
      /** What the child printed until now. */
      readonly output: ServerOutput;
      /** The end of what the child printed, once an exited child has said everything. */
      readonly settledOutput: Effect.Effect<ServerOutput>;
      readonly stop: Effect.Effect<void, CliAdapterError>;
    },
    CliAdapterError,
    Scope.Scope
  >;
}

/** What the health checks read of the server they wait for. */
export interface HealthCheckedServer {
  readonly child: Pick<RuntimeSubprocess, "exitCode" | "signalCode" | "exited">;
  readonly output: ServerOutput;
  readonly settledOutput: Effect.Effect<ServerOutput>;
}

/** Probe callbacks captured once per native startup Layer. */
export interface StartNativeOperations {
  /**
   * Allocates dynamic port zero through a finite listener.
   * @param port - Requested port.
   * @param hostname - Bind address.
   * @returns Actual port only after the listener closes.
   */
  readonly allocate: (port: number, hostname: string) => Effect.Effect<number, CliAdapterError>;
  /**
   * Sends one cancellable readiness request and closes its response body.
   * @param url - Fixed health endpoint.
   * @returns HTTP success status after body release.
   */
  readonly health: (url: string) => Effect.Effect<boolean, CliAdapterError>;
}
