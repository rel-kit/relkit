import type { AccessRule, DescriptorMetadata } from "../contracts/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { ErrorDescriptorAny } from "./define-error.js";
import type { FunctionDependencies } from "./types.js";
import type { FunctionToolMetadata } from "./function-tool.js";

/** Inputs for a function descriptor shared by authoring packages.
 * @example createFunctionDescriptor({ id: "orders.get", input, output, invocationMode: "callable", handler });
 */
export interface FunctionDescriptorFactoryOptions extends DescriptorMetadata {
  readonly id: string;
  readonly input: StandardSchemaV1;
  readonly output: StandardSchemaV1;
  readonly progress?: StandardSchemaV1;
  readonly invocationMode: "callable" | "event-only";
  readonly handler: (...args: any[]) => unknown;
  readonly errors?: readonly ErrorDescriptorAny[];
  readonly dependencies?: FunctionDependencies;
  readonly access?: AccessRule<never, unknown>;
  readonly timeoutMs?: number;
  readonly concurrency?: number;
  /** How the database writes of one call commit: together, or each on its own. */
  readonly transaction?: "per-call" | "invocation";
  /** Whether the function only reads its databases, on a replica when it can (Labs). */
  readonly databaseAccess?: "read" | "write";
  /** `"eventual"` lets a read function use a replica that has not caught up (Labs). */
  readonly consistency?: "causal" | "eventual";
  readonly tool?: FunctionToolMetadata;
  readonly onBefore?: (...args: any[]) => unknown;
  readonly onAfter?: (...args: any[]) => unknown;
  readonly descriptorFields?: Readonly<Record<string, unknown>>;
}
