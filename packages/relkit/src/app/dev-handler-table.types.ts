/** Contracts of the development handler table and its reload hook. */
import type { ApplicationGraph } from "../graph/index.js";
import type { ApplicationContextResolver } from "./context-resolver.types.js";
import type { ConstantsDescriptor, PromptDescriptor } from "./context-descriptors.types.js";

/** A handler as the generated server stores it: a function or a handler-bearing descriptor. */
export type SwappableHandler = object;

/**
 * The function registry shape the engine's verified registry has; declared structurally
 * here because `relkit/host` may not depend on the engine.
 */
export interface SwappableRegistry extends ReadonlyMap<string, SwappableHandler> {
  readonly graphHash: string;
  readonly functionIds: readonly string[];
  readonly handlers: Readonly<Record<string, SwappableHandler>>;
  readonly targets: Readonly<Record<string, object>>;
}

/** The manifest maps the running server reads handlers and targets from. */
export interface SwappableManifest {
  readonly functions?: Record<string, SwappableHandler>;
  readonly targets?: Record<string, object>;
  /** Constants descriptors by stored ID. */
  readonly constants?: Readonly<Record<string, ConstantsDescriptor>>;
  /** Prompt descriptors by export name. */
  readonly prompts?: Readonly<Record<string, PromptDescriptor>>;
}

/**
 * The handlers and the constants and prompts that belong together. An invocation takes one
 * generation when it starts and keeps it, with the functions it calls through its context, until it
 * ends. A call that starts an invocation of its own, such as an agent's tool, takes the serving one.
 */
export interface HandlerGeneration {
  /** Registry verified against this generation's graph and manifest. */
  readonly registry: SwappableRegistry;
  /** Resolves the constants and prompts of this generation's manifest. */
  readonly contextResolver: ApplicationContextResolver;
}

/** Manifest maps that a reload must leave untouched; a re-evaluated entry forces a restart. */
export interface ReloadedManifest extends SwappableManifest {
  readonly middleware?: Readonly<Record<string, object>>;
  readonly hooks?: Readonly<Record<string, object>>;
  readonly requestTransforms?: Readonly<Record<string, object>>;
  readonly agents?: Readonly<Record<string, object>>;
  readonly tools?: Readonly<Record<string, object>>;
  readonly channels?: Readonly<Record<string, object>>;
  readonly tasks?: Readonly<Record<string, object>>;
  readonly jobs?: Readonly<Record<string, object>>;
  readonly application?: object;
}

/** The serving generation, which a reload replaces atomically. */
export interface HandlerTable {
  /** Registry for holders that outlive a swap; it always delegates to the current generation. */
  readonly registry: SwappableRegistry;
  /** The serving generation; read it once for each invocation. */
  readonly current: HandlerGeneration;
  /** Number of swaps applied since startup. */
  readonly generation: number;
  /**
   * Replaces the generation and the manifest's function and target entries in one step.
   * @param next - Registry and context resolver built from the new graph and manifest.
   * @param manifest - The new generation's manifest maps.
   */
  readonly swap: (next: HandlerGeneration, manifest: SwappableManifest) => void;
}

/** A request from `relkit dev` to load a new handler table. */
export interface DevelopmentReloadRequest {
  readonly type: "relkit.dev.reload";
  /** Correlates the acknowledgement. */
  readonly id: number;
  /** Manifest module file name in the server directory. */
  readonly manifest: string;
  /** Graph JSON file name in the server directory. */
  readonly graph: string;
}

/** The server's answer to a reload request. */
export type DevelopmentReloadReply =
  | {
      readonly type: "relkit.dev.reloaded";
      readonly id: number;
      readonly ok: true;
      /** Application modules evaluated again, project-relative. */
      readonly reimported: readonly string[];
      readonly pid: number;
    }
  | {
      readonly type: "relkit.dev.reloaded";
      readonly id: number;
      readonly ok: false;
      readonly error: string;
      readonly pid: number;
    };

/** Inputs the generated server supplies to the reload hook. */
export interface DevelopmentReloadOptions {
  readonly projectRoot: string;
  /** Directory of the running server's `index.ts`. */
  readonly serverDirectory: string;
  readonly table: HandlerTable;
  /** Manifest the server started with; later reloads compare against the last one applied. */
  readonly runtimeManifest: ReloadedManifest;
  /**
   * Verifies a graph and manifest pair, and reads its constants and prompts, as startup does.
   * @param graph - Graph of the new generation.
   * @param manifest - Manifest module's `runtimeManifest` export.
   * @returns The generation to serve; throws when the pair does not match.
   */
  readonly createGeneration: (
    graph: ApplicationGraph,
    manifest: SwappableManifest,
  ) => HandlerGeneration;
}
