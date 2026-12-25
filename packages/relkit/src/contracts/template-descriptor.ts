/**
 * Checks the options the email, PDF and notification descriptors share: the stable id, the Standard
 * Schema input, the named examples and, for the two with a template, its name and the fields that
 * take a value or a function of the input. Each descriptor adds its own fields; no check loads a
 * template or an engine.
 */
import { canCarryStandardSchema } from "./descriptor.js";

/** The name of the call whose options are checked, used in every message. */
type DefinerName = "defineEmail" | "definePdf" | "defineNotification";

/**
 * Checks that the options are an object and carry only the options the definer accepts.
 * @param definer - The call whose options are checked, such as `definePdf`.
 * @param options - The authored options.
 * @param accepted - Every option the definer accepts.
 * @throws TypeError naming the first option the definer does not accept.
 * @example assertTemplateOptions("definePdf", { id: "a" }, new Set(["id"]));
 */
export function assertTemplateOptions(
  definer: DefinerName,
  options: unknown,
  accepted: ReadonlySet<string>,
): asserts options is Readonly<Record<string, unknown>> {
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError(`${definer} options must be an object.`);
  for (const key of Object.keys(options))
    if (!accepted.has(key)) throw new TypeError(`"${key}" is not a ${definer} option.`);
  const input = (options as { readonly input?: unknown }).input;
  const standard = canCarryStandardSchema(input) ? input["~standard"] : undefined;
  if (
    standard === null ||
    typeof standard !== "object" ||
    (standard as { readonly version?: unknown }).version !== 1 ||
    typeof (standard as { readonly validate?: unknown }).validate !== "function"
  )
    throw new TypeError(`${definer} input must be a Standard Schema v1 validator.`);
}

/**
 * Checks a field that takes text or a function of the input.
 * @param definer - `defineEmail` or `definePdf`.
 * @param name - The field, such as `subject`.
 * @param value - Its authored value.
 * @param required - Whether the field must be present.
 * @throws TypeError when the value is neither non-empty text nor a function.
 * @example assertTextOrFunction("defineEmail", "subject", "Hi", true);
 */
export function assertTextOrFunction(
  definer: DefinerName,
  name: string,
  value: unknown,
  required: boolean,
): void {
  if (value === undefined && !required) return;
  if (typeof value === "function") return;
  if (typeof value === "string" && value.trim() !== "") return;
  throw new TypeError(`${definer} ${name} must be non-empty text or a function of the input.`);
}

/**
 * Checks the named examples: an object whose keys name example inputs.
 * @param definer - The call whose options are checked, such as `definePdf`.
 * @param value - The authored `examples`.
 * @throws TypeError when the value is not an object of named inputs.
 * @example assertExamples("defineEmail", { paid: { orderId: "1" } });
 */
export function assertExamples(definer: DefinerName, value: unknown): void {
  if (value === undefined) return;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${definer} examples must be an object of named inputs.`);
  for (const name of Object.keys(value))
    if (name.trim() === "") throw new TypeError(`${definer} example names must be non-empty.`);
}

/**
 * Checks a template name: the file name, without `.tsx`, of a file directly in the templates
 * folder of its kind.
 * @param definer - `defineEmail` or `definePdf`.
 * @param value - The authored `template`.
 * @throws TypeError when the value is not a bare file name.
 * @example assertTemplateName("defineEmail", "order-receipt");
 */
export function assertTemplateName(definer: DefinerName, value: unknown): void {
  if (value === undefined) return;
  if (
    typeof value !== "string" ||
    value.trim() !== value ||
    value === "" ||
    value.startsWith(".") ||
    /[/\\]/.test(value) ||
    value.endsWith(".tsx")
  )
    throw new TypeError(
      `${definer} template must be a file name in the templates folder, without a folder or .tsx, such as "order-receipt".`,
    );
}
