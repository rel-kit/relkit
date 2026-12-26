import type { DescriptorMetadata } from "../contracts/index.js";
import type { ErrorRetryInput, ErrorRetry } from "../invocation/index.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";
import type { DeclaredError } from "./define-error.js";

/** HTTP mapping for a declared error.
 * @example const http: ErrorHttpMapping = { status: 404 };
 */
export interface ErrorHttpMapping {
  /** Status code a route answers with when a function returns the error. */
  readonly status: number;
}

/** Stable reference to an application error.
 * @example const ref: ErrorRef = { kind: "error", id: "orders.not-found" };
 */
export interface ErrorRef<Id extends string = string> {
  readonly kind: "error";
  readonly id: Id;
}

/** Callable descriptor for creating a declared error.
 * @example const error = new NotFound({ id: "one" });
 */
export interface ErrorDescriptor<
  Id extends string,
  Data,
  DataSchema extends StandardSchemaV1 = StandardSchemaV1,
> extends DescriptorMetadata {
  readonly kind: "error";
  readonly id: Id;
  readonly ref: ErrorRef<Id>;
  readonly data: DataSchema;
  readonly message: string | ((data: Data) => string);
  readonly http?: ErrorHttpMapping;
  readonly retry: ErrorRetry;
  readonly afterMs?: number;
  readonly create: (input: InferInput<DataSchema>) => DeclaredError<Id, Data>;
  new (input: InferInput<DataSchema>): DeclaredError<Id, Data>;
}

/** Any declared error descriptor for heterogeneous collections. */
export type ErrorDescriptorAny = ErrorDescriptor<string, any, StandardSchemaV1<any, any>>;

/** Options for constructing a declared error descriptor.
 * @example defineError({ id: "orders.not-found", data: s.object({ id: s.string() }), message: "Missing" });
 */
export interface DefineErrorOptions<
  Id extends string,
  DataSchema extends StandardSchemaV1,
> extends DescriptorMetadata {
  /** The error's public code; required because it must not change when the file moves. */
  readonly id: Id;
  /** Schema of the details callers receive with the error. */
  readonly data: DataSchema;
  /** Text of the error: a string, or a function that builds it from `data`. */
  readonly message: string | ((data: InferOutput<DataSchema>) => string);
  /** How a route answers with the error; `status` is the HTTP status code. */
  readonly http?: ErrorHttpMapping;
  /**
   * Whether durable work tries again: `"never"` (default), `"later"` or a minimum delay. Omitted in a
   * task that declares the error, it means the task's own retry policy.
   */
  readonly retry?: ErrorRetryInput;
}
