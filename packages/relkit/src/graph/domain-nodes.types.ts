import type { JsonValue } from "../contracts/index.js";
import type { GeneratedFunctionMarker } from "./foundation-nodes.types.js";
import type { GraphNodeBase } from "./model.js";

/**
 * Whether a domain contract is public or internal.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: DomainExposure): void => { console.log(value); };
 */
export type DomainExposure = "public" | "internal";

/**
 * Function contract with invocation mode and schemas.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: FunctionNode): void => { console.log(value); };
 */
export interface FunctionNode extends GraphNodeBase<"function"> {
  readonly invocationMode: "callable" | "event-only";
  readonly publishes?: JsonValue;
  readonly exposure?: DomainExposure;
  readonly input: JsonValue;
  readonly output: JsonValue;
  readonly progress?: JsonValue;
  readonly errors?: JsonValue;
  /** Who may call the function: `roles`, `permissions` and `predicate: true` for an `allow` check. */
  readonly access?: JsonValue;
  readonly dependencies?: JsonValue;
  readonly timeoutMs?: number;
  readonly concurrency?: number;
  /** How its database writes commit; absent means together, per invocation. */
  readonly transaction?: "per-call" | "invocation";
  /** `"read"` for a function that only reads, on a replica when it can (Labs). */
  readonly databaseAccess?: "read";
  /** `"eventual"` when a read function may use a replica that has not caught up (Labs). */
  readonly consistency?: "eventual";
  readonly generated?: GeneratedFunctionMarker;
}

/**
 * Named error contract emitted by the compiler.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ErrorNode): void => { console.log(value); };
 */
export interface ErrorNode extends GraphNodeBase<"error"> {
  readonly exposure: DomainExposure;
  readonly data: JsonValue;
  readonly http?: JsonValue;
  readonly retry: JsonValue;
  readonly title?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
}
