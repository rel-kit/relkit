import type { RejectUnknownOptions } from "../contracts/index.js";
import type { InferOutput, StandardSchemaV1 } from "../schema/index.js";
import type { ErrorDescriptorAny } from "./define-error.js";
import type { DeclaredError, FailContext, ResolvedErrors } from "./reference-names.types.js";
import type { FunctionToolMetadata } from "./function-tool.js";
import type { FunctionHandlerValidation } from "./handler-result.js";
import type {
  DefineFunctionOptions,
  FunctionContext,
  FunctionDependencies,
  FunctionLifecycleHook,
} from "./types.js";

/** Infers schemas and context before validating the handler's inferred return type.
 * @internal
 */
export type FunctionCallOptions<
  Id extends string,
  InputSchema extends StandardSchemaV1,
  OutputSchema extends StandardSchemaV1,
  Dependencies extends FunctionDependencies,
  ProgressSchema extends StandardSchemaV1 | undefined,
  Access extends "read" | "write" = "write",
  Errors extends readonly DeclaredError[] = readonly [],
> = Omit<
  DefineFunctionOptions<
    Id,
    InputSchema,
    OutputSchema,
    Dependencies,
    readonly ErrorDescriptorAny[],
    ProgressSchema
  >,
  "handler" | "onBefore" | "onAfter" | "databaseAccess" | "errors"
> & {
  /** Declared errors the handler may return: their names, such as `"orders.notFound"`, or the
   * imported errors. */
  readonly errors?: Errors;
  /**
   * `"read"` for a function that only reads, on a replica when one has caught up; its context has
   * no write method.
   */
  readonly databaseAccess?: Access;
  // Repeats the constraint so an editor lists the dependency kinds while the object is being
  // typed: inference from the object is blocked then, and `Dependencies` alone has no members.
  readonly dependencies?:
    | import("./function-context.types.js").FunctionDependencyMap
    | import("./dependency-names.types.js").FunctionDependencyList;
  /** Runs before the handler and may replace the validated input. */
  readonly onBefore?: FunctionLifecycleHook<InferOutput<InputSchema>, Dependencies, ProgressSchema>;
  /** Runs after the handler succeeds and may replace the output before it is validated. */
  readonly onAfter?: FunctionLifecycleHook<InferOutput<OutputSchema>, Dependencies, ProgressSchema>;
  /** The function's logic: receives the validated input and `context`, returns the output. With
   * errors listed by name, `context.fail` raises them. */
  readonly handler: (
    input: InferOutput<InputSchema>,
    context: FunctionContext<Dependencies, ProgressValue<ProgressSchema>, Access> &
      FailContext<Errors>,
  ) => unknown;
};

/** Reports an option `defineFunction` does not have on its key; `publishes` was removed.
 * @internal
 */
export type FunctionUnknownOptions<Options, Known extends PropertyKey> = RejectUnknownOptions<
  Options,
  Known,
  { readonly publishes: "dependencies.events" }
>;

/** Rejects handler output or declared-error mismatches after contextual inference.
 * @internal
 */
export type FunctionCallValidation<
  Options extends { readonly handler: (...args: never[]) => unknown },
  Output,
> =
  FunctionHandlerValidation<
    Awaited<ReturnType<Options["handler"]>>,
    Output,
    ErrorListOf<Options>
  > extends infer Validation
    ? keyof Validation extends never
      ? {}
      : { readonly handler: Validation }
    : never;

/** Retains the literal declared-error list, defaulting to no expected errors.
 * @internal
 */
export type ErrorListOf<Options> = Options extends {
  readonly errors: infer Errors extends readonly DeclaredError[];
}
  ? ResolvedErrors<Errors>
  : readonly [];

/** Retains tool metadata only when the function options actually declare it.
 * @internal
 */
export type ToolMetadataOf<Options> = Options extends { readonly tool: infer Tool }
  ? Tool extends FunctionToolMetadata
    ? Tool
    : undefined
  : undefined;

/** Infers progress values while forbidding progress without an authored schema. */
type ProgressValue<Schema extends StandardSchemaV1 | undefined> = Schema extends StandardSchemaV1
  ? InferOutput<Schema>
  : never;
