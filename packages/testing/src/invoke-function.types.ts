import type { MaybePromise } from "relkit/contracts";
import type {
  AccessPrincipalSource,
  DependencyClientSources,
  FunctionRegistry,
  InvocationContext,
  InvocationHooks,
  InvocationIdSource,
} from "relkit/engine";
import type { InferInput, InferOutput, StandardSchemaV1 } from "relkit/schema";
import type { TestServiceHooks, TestServiceProps } from "./service-test-values.js";

/** Native function descriptor retaining input, output and dependency validation. */
export interface StandaloneFunctionTarget {
  readonly id: string;
  readonly input: StandardSchemaV1;
  readonly output: StandardSchemaV1;
  readonly errors?: readonly { readonly id: string; readonly data: StandardSchemaV1 }[];
  /** Declared dependencies: lists of names (design D3), or the earlier maps of descriptors. */
  readonly dependencies?:
    | import("relkit/engine").DependencyDeclarations
    | Readonly<Partial<Record<string, readonly string[]>>>;
  readonly publications?: Readonly<Record<string, import("relkit/engine").DependencyRefLike>>;
  readonly timeoutMs?: number;
  readonly concurrency?: number;
  readonly handler: (...arguments_: readonly never[]) => MaybePromise<unknown>;
}

/**
 * Input inferred from the target's native schema authority.
 * @typeParam Target - Native descriptor determining the derived schema or handler type.
 */
export type FunctionInput<Target extends { readonly input: StandardSchemaV1 }> = InferInput<
  Target["input"]
>;

/**
 * Output inferred from the target's native schema authority.
 * @typeParam Target - Native descriptor determining the derived schema or handler type.
 */
export type FunctionOutput<Target extends { readonly output: StandardSchemaV1 }> = InferOutput<
  Target["output"]
>;

/**
 * Context inferred from the native handler, preserving required cancellation.
 * @typeParam Target - Native descriptor determining the derived schema or handler type.
 */
export type FunctionContextOf<Target> =
  Target extends Record<"handler", (input: infer _Input, context: infer Context) => unknown>
    ? Context extends { readonly signal: AbortSignal }
      ? Context
      : InvocationContext
    : InvocationContext;

/**
 * Direct invocation dependencies and native hooks without process environment reads.
 * @typeParam Context - Caller context patch retaining the native cancellation signal.
 */
export interface InvokeFunctionOptions<Context extends { readonly signal: AbortSignal }> {
  readonly registry?: FunctionRegistry;
  readonly env?: Readonly<Record<string, unknown>>;
  /** Clients by kind. `hooks` replaces hooks of exported and imported services by service name,
   * then hook word: `{ hooks: { payments: { customer: async (id) => … } } }`. Hooks are Labs. */
  readonly clients?: DependencyClientSources & { readonly hooks?: TestServiceHooks };
  /** Props by service name, replacing the export's `dev` props in a package's own tests, or an
   * import's props in an application, for this invocation and the ones it starts. Each is validated
   * against the export's schema with its defaults; a rejected value fails the handler that reads
   * `context.props` with `RELKIT_SERVICE_IMPORT_PROPS_INVALID`. Labs: can change in any release. */
  readonly props?: TestServiceProps;
  readonly signal?: AbortSignal;
  readonly now?: () => number;
  readonly idSource?: InvocationIdSource;
  readonly context?: InvocationHooks<Context>["context"];
  readonly hooks?: InvocationHooks<Context>;
  /** The caller that access rules see. Without it, the caller is read from the context's
   * `auth.getSession()` session, which has no session (an anonymous caller) unless the
   * context supplies one, and which carries no permissions. */
  readonly principal?: AccessPrincipalSource;
}
