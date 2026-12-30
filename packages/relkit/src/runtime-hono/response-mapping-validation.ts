import type { HttpTriggerRegistration } from "../graph/index.js";
import { validate } from "../schema/index.js";
import { Effect } from "effect";
import { httpBoundary } from "./http-effect.js";
import type { RequestFailure } from "./request-failure.js";
import { findSchema, type ResponseDeclaration } from "./response-mapping-utils.js";
import type { ResponseMappingOptions } from "./response-mapping.types.js";
import { thrownFailure } from "./thrown-failure.js";
import { valueFindings } from "./value-findings.js";

const RESPONSE_INVALID = "RELKIT_RESPONSE_INVALID";

/** Validates foreign Standard Schema implementations only outside production mode.
 * @param trigger - Registered route declaration with its target and transport contract.
 * @param declaration - Selected response declaration used to locate its output schema.
 * @param value - Value inspected, validated or projected by this operation.
 * @param options - Application dependencies and configuration for this domain.
 * @returns An Effect yielding why the schema refuses the value, or undefined when it accepts it or
 *   when checking is disabled.
 */
export const refusedResponse = Effect.fn("ResponseMapping.validate")(function* (
  trigger: HttpTriggerRegistration,
  declaration: ResponseDeclaration | undefined,
  value: unknown,
  options: ResponseMappingOptions,
) {
  if (options.mode === "production") return undefined;
  const schema = findSchema(trigger, declaration, options.responseSchemas);
  if (schema === undefined) return undefined;
  return yield* httpBoundary("response.validate", () =>
    Promise.resolve(validate(schema, value as never)),
  ).pipe(
    Effect.map((result): RequestFailure | undefined =>
      "value" in result
        ? undefined
        : {
            code: RESPONSE_INVALID,
            type: "ResponseInvalid",
            summary: `The response does not match the schema route "${trigger.id}" declares for it.`,
            findings: () => valueFindings(schema, value, result.issues),
          },
    ),
    Effect.catch(({ cause }) =>
      Effect.succeed({ ...thrownFailure(cause), code: RESPONSE_INVALID }),
    ),
  );
});

/** Describes a body that could not be written as JSON.
 * @param cause - Why it could not.
 * @returns The failure.
 */
export function unwritable(cause: unknown): RequestFailure {
  return { ...thrownFailure(cause), code: RESPONSE_INVALID, type: "ResponseInvalid" };
}
