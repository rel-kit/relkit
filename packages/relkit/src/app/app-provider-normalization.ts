import { serializeJson } from "../contracts/index.js";
import { Effect } from "effect";
import { AppValidationFailure } from "./app-validation.js";

/** Copies a serializable configuration value through RelKit's serializer.
 * @param value - Configuration value to copy.
 * @returns A JSON copy or AppValidationFailure.
 * @example Effect.runSync(copyEffect({ port: 3000 }));
 */
export const copyEffect = Effect.fn("App.copy")(<Value>(value: Value) =>
  Effect.try({
    try: () => JSON.parse(serializeJson(value)) as Value,
    catch: failure,
  }),
);

/** Keeps original errors available to compatibility adapters. */
function failure(cause: unknown): AppValidationFailure {
  return new AppValidationFailure({
    message: cause instanceof Error ? cause.message : String(cause),
    cause,
  });
}
