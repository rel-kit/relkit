/**
 * Declared errors listed by name (design D10): `errors: ["orders.notFound"]`. An error is not
 * imported, so a function, task or event function keeps the list as written under `declaredErrors`, which
 * the compiler reads to resolve the same error nodes an import gives, and reads `errors` through a getter
 * that gives the bound errors once the generated manifest binds them. An error with a dotted `id` is
 * known by name from its definition (see `defineError`), so a direct test without a manifest finds it.
 */
import { isDescriptorName, namedDescriptorLookup } from "../invocation/descriptor-names.js";
import { FunctionInputError } from "./function-input-error.js";

/** Whether a declared-error list names at least one error. */
export function hasErrorNames(errors: readonly unknown[] | undefined): boolean {
  return errors?.some((entry) => typeof entry === "string") === true;
}

/**
 * Checks the names of a declared-error list for shape.
 * @param errors - The authored list.
 * @param isError - Recognizes an imported error descriptor.
 * @returns Whether every entry is an error descriptor or a name.
 */
export function isDeclaredErrorList(
  errors: readonly unknown[],
  isError: (value: unknown) => boolean,
): boolean {
  return errors.every((entry) => isError(entry) || isDescriptorName(entry));
}

/**
 * Replaces a descriptor's `errors` with the getter of a list that names errors, and adds
 * `declaredErrors`, the list as written. Call it before the descriptor is frozen.
 * @param descriptor - The descriptor being built.
 * @param errors - The checked list: error descriptors and names.
 */
export function defineNamedErrors(
  descriptor: Record<string, unknown>,
  errors: readonly unknown[],
): void {
  const entries = errors.map((entry) =>
    typeof entry === "string" ? namedDescriptorLookup("error", entry) : () => entry as object,
  );
  descriptor.declaredErrors = Object.freeze([...errors]);
  delete descriptor.errors;
  Object.defineProperty(descriptor, "errors", {
    enumerable: true,
    // A name nothing has bound is left out: the handler cannot return an error it cannot build.
    get: () => Object.freeze(entries.flatMap((lookup) => lookup() ?? [])),
  });
}

/**
 * `context.fail` for a definition whose error list holds names (design D11). It throws the declared
 * error, so the runtime handles it as a thrown instance: same public code, data check, HTTP status,
 * retry hint and telemetry. Data the schema refuses throws as `new <error>(data)` does, and is reported
 * as an invalid declared error.
 * @param declared - The list as written, from `declaredErrors`.
 * @returns The `fail` of the handler's context, or undefined when the list names no error.
 */
export function contextFail(
  declared: readonly unknown[] | undefined,
): ((name: string, data?: unknown) => never) | undefined {
  if (declared === undefined || !hasErrorNames(declared)) return undefined;
  const lookups = new Map(
    declared.flatMap((entry) =>
      typeof entry === "string" ? [[entry, namedDescriptorLookup("error", entry)] as const] : [],
    ),
  );
  return (name, data) => {
    const error = lookups.get(name)?.() as
      { readonly create?: (input: unknown) => Error } | undefined;
    if (typeof error?.create !== "function")
      throw new FunctionInputError(`No error named "${name}" is listed and bound here`);
    throw error.create(data);
  };
}
