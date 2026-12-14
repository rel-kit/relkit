import type {
  DependencyBridge,
  DependencyClientSources,
  DependencyDeclarations,
  DirectFunctionInvoker,
  DirectTaskInvoker,
} from "./dependencies.js";

/** Base shared handler context with optional native client sources. */
export interface InvocationContextBase {
  readonly invocation: unknown;
  readonly signal: AbortSignal;
  readonly env: Readonly<Record<string, unknown>>;
  readonly log: unknown;
  readonly time: unknown;
}

/** Declarations and dispatch bridges used to replace client maps safely. */
export interface ContextBuildOptions {
  readonly ownerId: string;
  /**
   * Stored ID that resolves a list entry naming the owner's own service, when `ownerId` is a graph
   * ID such as `task.<stored ID>`. Defaults to `ownerId`.
   */
  readonly listOwnerId?: string;
  readonly dependencies?: DependencyDeclarations;
  readonly clients?: DependencyClientSources;
  readonly bridge?: DependencyBridge;
  readonly signal?: () => AbortSignal;
  readonly deadline?: () => number | undefined;
  readonly correlationId?: () => string | undefined;
  readonly causationInvocationId?: () => string | undefined;
  readonly traceId?: () => string | undefined;
  readonly now?: () => Date;
  readonly invokeFunction?: DirectFunctionInvoker;
  readonly invokeTask?: DirectTaskInvoker;
  readonly onDeclaredEdge?: (edge: import("../graph/index.js").GraphEdge) => void;
  readonly onObservedEdge?: (edge: import("../graph/index.js").ObservedEdge) => void;
  readonly onOperation?: (
    operation:
      | import("../buckets/index.js").BucketOperationObservation
      | import("../cache/index.js").CacheOperationObservation,
  ) => void;
  readonly trigger?: unknown;
  /** The definition's error list as written; names in it give the context `fail` (design D11). */
  readonly declaredErrors?: readonly unknown[];
  readonly progress?: import("../invocation/index.js").ProgressEmitter;
}
