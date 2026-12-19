/**
 * The values of an export's `props` (design D6, Labs): what `context.props` holds in every function,
 * task, job, event function and middleware of an exported service. The given values (the `dev` props
 * in the package's own project; an importer's props later) are validated against the export's schema,
 * so defaults are applied and a malformed value fails before any handler runs. Validation goes through
 * the injectable `SchemaValidator`; the result is frozen and shared by every invocation.
 */
import { Data, Effect } from "effect";
import {
  validateEffect,
  type SchemaExecutionError,
  type SchemaInvalidError,
} from "../schema/standard-schema-effect.js";
import type { StandardFailure } from "../schema/standard-schema.types.js";
import type { ExportedServiceAny } from "./export-service.types.js";

/**
 * The given props do not match the export's schema.
 * @experimental
 */
export class ExportPropsInvalidError extends Data.TaggedError("ExportPropsInvalidError")<{
  /** Name of the exported service whose props were rejected. */
  readonly service: string;
  /** The schema's issues, each with the path of the wrong prop; values are not repeated. */
  readonly issues: StandardFailure["issues"];
}> {
  override get message(): string {
    const paths = this.issues.map((issue) =>
      issue.path === undefined || issue.path.length === 0
        ? "(props)"
        : issue.path.map(segment).join("."),
    );
    return `The props of ${this.service} are invalid at ${paths.join(", ")}.`;
  }
}

/** One path segment as text. */
function segment(part: PropertyKey | { readonly key: PropertyKey }): string {
  return String(typeof part === "object" ? part.key : part);
}

/**
 * Validates the given props against an export's schema and applies its defaults.
 * @param exported - The exported service.
 * @param given - Props as given; absent counts as an empty object.
 * @returns An Effect of the frozen props, `{}` when the export declares no schema; it fails with
 *   `ExportPropsInvalidError` for a value the schema rejects and keeps the schema's own failures for a
 *   broken validator. It requires `SchemaValidator`.
 * @experimental
 */
export const resolveExportPropsEffect = Effect.fn("Services.resolveExportProps")(function* (
  exported: ExportedServiceAny,
  given: Readonly<Record<string, unknown>> | undefined,
) {
  const schema = exported.props;
  if (schema === undefined) return Object.freeze({}) as Readonly<Record<string, unknown>>;
  const props = yield* Effect.catchTag(
    validateEffect(schema, given ?? {}),
    "SchemaIssuesError",
    (error) =>
      Effect.fail(
        new ExportPropsInvalidError({ service: exported.service.id, issues: error.issues }),
      ),
  );

  return Object.freeze(props as Readonly<Record<string, unknown>>);
});

/**
 * Failures `resolveExportPropsEffect` keeps from a broken validator.
 * @experimental
 */
export type ExportPropsSchemaError = SchemaInvalidError | SchemaExecutionError;
