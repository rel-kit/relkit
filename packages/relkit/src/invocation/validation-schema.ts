import { isAccessFailureId } from "../contracts/index.js";
import { Cause, Data, Effect, Exit } from "effect";
import { validate } from "../schema/index.js";
import { InvocationValidationError } from "./contracts.js";
import { unexpectedDefect } from "./failure.js";
import { getDescriptorIdentity } from "./identity.js";
import { observeInvocation } from "./invocation-observability.js";
import { UndeclaredError } from "./undeclared-error.js";
import { keepValidated } from "./validated-value.js";
import type {
  InvocationErrorDefinition,
  InvocationFailure,
  StandardResult,
  StandardSchemaV1,
} from "./validation-schema.types.js";

/** A schema validation or validator execution failure in the Effect channel.
 * @example Effect.catchTag(validatedEffect(schema, input, "input"), "SchemaValidationFailure", () => Effect.void);
 */
export class SchemaValidationFailure extends Data.TaggedError("SchemaValidationFailure")<{
  readonly phase: "input" | "output";
  readonly cause: unknown;
  readonly message: string;
}> {}

/** Validates an invocation value with a tagged failure.
 * @param schema - Standard Schema to run.
 * @param value - Candidate value.
 * @param phase - Input or output validation phase.
 * @param functionId - The function whose schema it is, which a failure names.
 * @returns The parsed value or `SchemaValidationFailure`.
 * @example await Effect.runPromise(validatedEffect(schema, input, "input"));
 */
export function validatedEffect(
  schema: StandardSchemaV1,
  value: unknown,
  phase: "input" | "output",
  functionId?: string,
): Effect.Effect<unknown, SchemaValidationFailure> {
  return observeInvocation(
    "validation.schema",
    Effect.gen(function* () {
      const result = yield* Effect.tryPromise({
        try: () =>
          Promise.resolve(validate(schema, value as never)) as Promise<StandardResult<unknown>>,
        catch: (cause) =>
          new SchemaValidationFailure({
            phase,
            cause: unexpectedDefect(cause),
            message: "Schema validator failed",
          }),
      });
      if (!("value" in result))
        return yield* Effect.fail(
          new SchemaValidationFailure({
            phase,
            cause: keepValidated(new InvocationValidationError(phase, result.issues), {
              schema,
              value,
              issues: result.issues,
              functionId,
            }),
            message: `${phase} validation failed`,
          }),
        );
      return result.value;
    }),
  );
}

/** Promise compatibility adapter for Standard Schema validation.
 * @param schema - Standard Schema to run.
 * @param value - Candidate value.
 * @param phase - Input or output validation phase.
 * @param functionId - The function whose schema it is, which a failure names.
 * @returns The parsed value.
 * @throws InvocationValidationError for issues, or the established unexpected defect.
 * @example await validated(schema, input, "input");
 */
export async function validated(
  schema: StandardSchemaV1,
  value: unknown,
  phase: "input" | "output",
  functionId?: string,
): Promise<unknown> {
  try {
    return await Effect.runPromise(validatedEffect(schema, value, phase, functionId));
  } catch (cause) {
    if (cause instanceof SchemaValidationFailure) throw cause.cause;
    throw cause;
  }
}

/** Invokes an observational hook; its failure cannot replace an invocation result.
 * @param hook - Optional callback.
 * @param value - Callback value.
 * @returns Void with no expected failure; hook failures are intentionally ignored.
 * @example await Effect.runPromise(callHookEffect(onStart, record));
 */
export function callHookEffect<T>(
  hook: ((value: T) => unknown) | undefined,
  value: T,
): Effect.Effect<void> {
  return observeInvocation(
    "validation.hook",
    Effect.ignore(
      Effect.tryPromise({
        try: async () => {
          await hook?.(value);
        },
        catch: (cause) => cause,
      }),
    ),
  );
}

/** Promise compatibility adapter for an observational hook.
 * @param hook - Optional callback.
 * @param value - Callback value.
 * @returns Void after the callback settles.
 * @example await callHook(onStart, record);
 */
export function callHook<T>(hook: ((value: T) => unknown) | undefined, value: T): Promise<void> {
  return Effect.runPromise(callHookEffect(hook, value));
}

/** Validates a declared application error's data without replacing the original error.
 * @param definitions - Declared error schemas.
 * @param error - Candidate invocation error.
 * @param functionId - The function that raised it, which the defect names.
 * @returns The original error, or an unexpected defect for undeclared or invalid data.
 * @example await Effect.runPromise(validateDeclaredErrorEffect(definitions, failure));
 */
export function validateDeclaredErrorEffect(
  definitions: readonly InvocationErrorDefinition[] | undefined,
  error: InvocationValidationError | InvocationFailure,
  functionId?: string,
): Effect.Effect<InvocationValidationError | InvocationFailure> {
  return observeInvocation(
    "validation.declared-error",
    Effect.gen(function* () {
      if (error instanceof InvocationValidationError || error.kind !== "application") return error;
      // Access rules raise built-in failures that no function declares.
      if (isAccessFailureId(error.id)) return error;
      const checked = yield* Effect.exit(
        Effect.tryPromise({
          try: async () => {
            const definition = definitions?.find(
              (candidate) => getDescriptorIdentity(candidate as object) === error.id,
            );
            if (definition === undefined)
              throw new UndeclaredError(error.id, "an error it does not declare", functionId);
            const result = (await validate(
              definition.data,
              error.data as never,
            )) as StandardResult<unknown>;
            return { result, schema: definition.data };
          },
          catch: (cause) => cause,
        }),
      );
      if (Exit.isFailure(checked)) return unexpectedDefect(Cause.squash(checked.cause));
      const { result, schema } = checked.value;
      if ("value" in result) return error;
      const refused = new UndeclaredError(
        error.id,
        "and the data of the error does not match its declaration",
        functionId,
      );
      return unexpectedDefect(
        keepValidated(refused, { schema, value: error.data, issues: result.issues }),
      );
    }),
  );
}

/** Promise compatibility adapter for declared error validation.
 * @param definitions - Declared error schemas.
 * @param error - Candidate invocation error.
 * @param functionId - The function that raised it, which the defect names.
 * @returns The original or normalized defect failure.
 * @example await validateDeclaredError(definitions, failure);
 */
export function validateDeclaredError(
  definitions: readonly InvocationErrorDefinition[] | undefined,
  error: InvocationValidationError | InvocationFailure,
  functionId?: string,
): Promise<InvocationValidationError | InvocationFailure> {
  return Effect.runPromise(validateDeclaredErrorEffect(definitions, error, functionId));
}
