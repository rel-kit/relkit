import { observeExecution } from "../runtime-effect/index.js";
import { contextFail } from "../functions/declared-error-names.js";
import { Effect } from "effect";
import type { ContextBuildOptions, InvocationContextBase } from "./context.types.js";
import type { DependencyClientSources } from "./dependencies.js";
import { buildDependencyClientsEffect, DEPENDENCY_CATEGORIES } from "./dependencies.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";
import { runEngineSync } from "./engine-runtime.js";
import { withExportProps } from "../services/export-runtime.js";
import { boundDatabaseOf } from "../services/import-bindings.js";
import {
  flattenSources,
  isListForm,
  nestClients,
  resolveLists,
  type ResolvedLists,
} from "./list-dependencies.js";
import { nestHooks, nestValues } from "./list-values.js";
export type { ContextBuildOptions, InvocationContextBase } from "./context.types.js";

/** Replaces the client maps with frozen maps derived only from declarations.
 * @typeParam Context - Handler context carrying cancellation authority.
 * @returns The frozen base context with guarded dependency maps and optional trigger/progress fields.
 * @param base - Base handler context before guarded client maps are installed.
 * @param options - Explicit configuration and dependencies for this operation.
 */
export function createContext<Context extends { readonly signal: AbortSignal }>(
  base: Context,
  options: ContextBuildOptions,
): Context {
  return runEngineSync(createContextEffect<Context>(base, options));
}

/** Compose createContext with the caller's Effect diagnostics and dependencies.
 * @param base - Validated base handler context.
 * @param options - Explicit operation configuration.
 * @returns A lazy Effect yielding the frozen context and propagating declared-client validation failures.
 * @typeParam Context - Handler context carrying cancellation authority.
 */
export const createContextEffect = Effect.fn("Engine.createContext")(
  <Context extends { readonly signal: AbortSignal }>(base: Context, options: ContextBuildOptions) =>
    observeExecution(
      "engine",
      "createContext",
      Effect.gen(function* () {
        // The list form names its dependencies; each is resolved to the descriptor bound to it.
        const lists = isListForm(options.dependencies)
          ? yield* resolveListsEffect(
              options.dependencies as Readonly<Record<string, unknown>>,
              options.listOwnerId ?? options.ownerId,
            )
          : undefined;
        const dependencies = lists?.declarations ?? options.dependencies;
        const built = yield* buildDependencyClientsEffect({
          ownerId: options.ownerId,
          ...(dependencies === undefined ? {} : { dependencies }),
          sources: listSources(base, options.clients, lists),
          ...(options.bridge === undefined ? {} : { bridge: options.bridge }),
          ...(options.signal === undefined ? {} : { signal: options.signal }),
          ...(options.deadline === undefined ? {} : { deadline: clientDeadline(options) }),
          ...(options.correlationId === undefined ? {} : { correlationId: options.correlationId }),
          ...(options.causationInvocationId === undefined
            ? {}
            : { causationInvocationId: options.causationInvocationId }),
          ...(options.traceId === undefined ? {} : { traceId: options.traceId }),
          ...(options.now === undefined ? {} : { now: options.now }),
          ...(options.invokeFunction === undefined
            ? {}
            : { invokeFunction: options.invokeFunction }),
          ...(options.invokeTask === undefined ? {} : { invokeTask: options.invokeTask }),
          ...(options.onDeclaredEdge === undefined
            ? {}
            : { onDeclaredEdge: options.onDeclaredEdge }),
          ...(options.onObservedEdge === undefined
            ? {}
            : { onObservedEdge: options.onObservedEdge }),
          ...(options.onOperation === undefined ? {} : { onOperation: options.onOperation }),
        });
        const clients = lists === undefined ? built : nestClients(built, lists.declarations);
        const fail = contextFail(options.declaredErrors);
        const context = {
          ...(lists === undefined
            ? base
            : listBase(base, lists, {
                id: options.listOwnerId ?? options.ownerId,
                dependencies: options.dependencies ?? {},
              })),
          ...clients,
          ...(lists === undefined || lists.hooks.length === 0
            ? {}
            : { hooks: nestHooks(lists.hooks, options.clients as HookSources) }),
          ...(options.trigger === undefined ? {} : { trigger: options.trigger }),
          ...(options.progress === undefined ? {} : { progress: options.progress }),
          ...(fail === undefined ? {} : { fail }),
        };
        return Object.freeze(
          withExportProps(context, options.listOwnerId ?? options.ownerId),
        ) as Context;
      }),
    ),
);

/** Client sources as `nestHooks` reads them. */
type HookSources = Parameters<typeof nestHooks>[1];

/**
 * Client sources: the base context's, then the caller's. In the list form both are also keyed by
 * full name, since a base built by a task context already holds clients nested by service.
 * @param base - Base handler context.
 * @param clients - Client sources the caller passes.
 * @param lists - The resolved list form, when the dependencies are lists.
 * @returns Sources by category.
 */
function listSources(
  base: object,
  clients: DependencyClientSources | undefined,
  lists: ResolvedLists | undefined,
): DependencyClientSources {
  const sources = { ...sourceMaps(base as InvocationContextBase), ...clients };
  return lists === undefined
    ? sources
    : (flattenSources(sources, lists.declarations) as DependencyClientSources);
}

/** The base context of the list form: no ambient database, constants or prompts but those listed. */
function listBase<Context extends object>(
  base: Context,
  lists: ResolvedLists,
  owner: Parameters<typeof boundDatabaseOf>[1],
): Context {
  const {
    database: _database,
    constants,
    prompts: _prompts,
    ...rest
  } = base as Context & {
    readonly database?: unknown;
    readonly constants?: Readonly<Record<string, unknown>>;
    readonly prompts?: unknown;
  };
  return {
    ...rest,
    ...(lists.database ? { database: boundDatabaseOf(base, owner) } : {}),
    ...nestValues(lists, constants ?? {}),
  } as unknown as Context;
}

/** Extract native client sources before replacing them with guarded declarations.
 * @returns Native sources for the supported dependency categories.
 * @param base - Base handler context before guarded client maps are installed.
 */
function sourceMaps(base: InvocationContextBase): DependencyClientSources {
  const value = base as InvocationContextBase & Record<string, unknown>;
  return Object.fromEntries(
    DEPENDENCY_CATEGORIES.flatMap((category) =>
      value[category] === undefined ? [] : [[category, value[category]]],
    ),
  ) as DependencyClientSources;
}

/**
 * Resolves a list-form declaration. A name with no client fails as not configured, naming it; any
 * other throw is a defect.
 * @param dependencies - The listed names by kind.
 * @param ownerId - Stored ID of the declaring descriptor.
 * @returns The resolved lists.
 */
function resolveListsEffect(
  dependencies: Readonly<Record<string, unknown>>,
  ownerId: string,
): Effect.Effect<ReturnType<typeof resolveLists>, DependencyNotConfiguredError> {
  return Effect.suspend(() => {
    try {
      return Effect.succeed(resolveLists(dependencies, ownerId));
    } catch (cause) {
      return cause instanceof DependencyNotConfiguredError ? Effect.fail(cause) : Effect.die(cause);
    }
  });
}

/**
 * The invocation's deadline on the wall clock that cache, bucket and event clients compare it with.
 * An invocation on another clock, such as a test clock that starts at 0, keeps the time it has left.
 * Wall time is meant here: the clients read Effect's live `Clock`, which is `Date.now()`. A client run
 * under an Effect `TestClock` would need the time left instead of an instant.
 * @param options - The invocation's deadline and the clock it was set on.
 * @returns A reader of the deadline in wall-clock milliseconds.
 */
function clientDeadline(options: ContextBuildOptions): () => number | undefined {
  const { deadline, now } = options;
  return () => {
    const at = deadline?.();
    return at === undefined || now === undefined ? at : Date.now() + (at - now().getTime());
  };
}
