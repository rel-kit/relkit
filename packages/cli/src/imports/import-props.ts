/**
 * The props an import writes (design D6 and D23, Labs), from the JSON Schema of the export's props
 * in its contract: every prop a `--prop key=value` gives, and every required prop (listed in
 * `required` with no default), asked for at a terminal. Each value is converted by the prop's JSON
 * Schema type and written as a literal; the check validates it against the real schema.
 */
import { Effect } from "effect";
import type { ExportContract } from "relkit/services";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import type { ImportAsker } from "./import-prompts.js";

/** The parts of a props JSON Schema the command reads. */
interface PropsSchema {
  readonly properties?: Readonly<
    Record<
      string,
      {
        readonly type?: string | readonly string[];
        readonly default?: string | number | boolean | object | null;
      }
    >
  >;
  readonly required?: readonly string[];
}

/**
 * The props an export requires: listed as required and without a default.
 * @param contract - The export's contract.
 * @returns The keys, in schema order.
 * @experimental
 */
export function requiredProps(contract: ExportContract): readonly string[] {
  const schema = (contract.props ?? {}) as PropsSchema;
  return (schema.required ?? []).filter(
    (key) => schema.properties?.[key] === undefined || !("default" in schema.properties[key]),
  );
}

/**
 * Chooses the props to write: each `--prop`, then each required prop not yet written.
 * @param folder - The import's folder, for messages.
 * @param contract - The export's contract.
 * @param given - The `--prop` values, by key.
 * @param written - The props the import already sets, for `--update`; they are kept.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The props to write, by key, as source literals. Fails with `RELKIT_ADD_USAGE` for a key
 *   the export does not take and `RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED` for a required prop
 *   missing headless, naming every missing key.
 * @experimental
 */
export const choosePropsEffect = Effect.fn("Imports.chooseProps")(function* (
  folder: string,
  contract: ExportContract,
  given: Readonly<Record<string, string>>,
  written: ReadonlySet<string>,
  asker: ImportAsker | undefined,
) {
  const properties = ((contract.props ?? {}) as PropsSchema).properties ?? {};
  const props: Record<string, string> = {};
  for (const [key, value] of Object.entries(given)) {
    if (!(key in properties))
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.usage,
          `${contract.service} takes no prop ${key}. Its props: ${Object.keys(properties).join(", ") || "none"}.`,
        ),
      );
    props[key] = literalOf(value, properties[key]?.type);
  }
  const missing = requiredProps(contract).filter((key) => !(key in props) && !written.has(key));
  if (missing.length > 0 && asker === undefined)
    return yield* Effect.fail(
      importFailure(
        IMPORT_COMMAND_CODES.choiceRequired,
        `${folder} needs the props ${missing.join(", ")}. Pass ${missing.map((key) => `--prop ${key}=<value>`).join(" ")}.`,
      ),
    );
  for (const key of missing)
    if (asker !== undefined)
      props[key] = literalOf(
        yield* asker.text(`Value of the prop ${key} for ${folder}`),
        properties[key]?.type,
      );

  return props;
});

/**
 * Writes a prop's text as a source literal of its schema type.
 * @param text - The value as typed.
 * @param type - The JSON Schema type, if one.
 * @returns A number or boolean literal for those types, the JSON text of an object or array that
 *   parses, else a string literal.
 */
function literalOf(text: string, type: string | readonly string[] | undefined): string {
  const types = [type ?? []].flat();
  if ((types.includes("number") || types.includes("integer")) && Number.isFinite(Number(text)))
    return String(Number(text));
  if (types.includes("boolean") && (text === "true" || text === "false")) return text;
  if (types.includes("object") || types.includes("array")) {
    try {
      return JSON.stringify(JSON.parse(text));
    } catch {
      return JSON.stringify(text);
    }
  }
  return JSON.stringify(text);
}
