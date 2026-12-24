/**
 * The variables of imports in the application's environment (design D12 and D17, Labs). Each import
 * reads the variables its contract lists, from the application variable its `env` option names, and
 * those join the application's environment declaration with the kind the contract records, so startup
 * validates them with the rest. A variable the application already declares, or that two imports
 * read, fails with `RELKIT_SERVICE_IMPORT_CONFLICT` instead of being shared.
 */
import { defineEnv, envVar } from "../config/env.js";
import type { EnvBuilder, EnvBuilderBase, EnvDefinition, EnvShape } from "../config/env.types.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { isBuiltInPackage } from "./built-in.js";
import { exportContractOf } from "./export-contract.js";
import { ImportConflictError } from "./import-errors.js";
import type { ExportEnvVariable } from "./export-contract.types.js";
import type { ImportState } from "./import-state.types.js";

/** One import as the environment sees it. */
interface ImportedVariables {
  /** The application's service name. */
  readonly service: string;
  /** What `importService` checked. */
  readonly state: ImportState;
}

const owners = sharedAcrossCopies(
  "imported-member-owners@1",
  () => new WeakMap<object, ImportedVariables>(),
);

/**
 * Records the import an instance belongs to; `importedMembersOf` calls it for each instance.
 * @param descriptor - The instance.
 * @param service - The application's service name.
 * @param state - The import.
 * @experimental
 */
export function recordImportMember(descriptor: object, service: string, state: ImportState): void {
  owners.set(descriptor, { service, state });
}

/**
 * The application's declaration with the variables of every import among the given descriptors.
 * @param definition - The application's `env`.
 * @param descriptors - Bound descriptors, such as the runtime manifest's targets; a member of an
 *   import names its import, and a value with a `descriptor` field is read through it.
 * @returns The same declaration without imports; otherwise a new one with their variables.
 * @throws ImportConflictError when the application or another import has a variable already.
 * @experimental
 */
export function withImportedEnv<S extends EnvShape>(
  definition: EnvDefinition<S>,
  descriptors: Iterable<unknown>,
): EnvDefinition<S> {
  const imports = importsAmong(descriptors);
  if (imports.size === 0) return definition;

  const holders = new Map<string, string>(
    Object.keys(definition.shape).map((name) => [name, "the application's env"]),
  );
  const added: Record<string, EnvBuilderBase> = {};
  for (const [state, service] of imports) {
    const owner = `the import ${service} (${state.packageName})`;
    const kinds = new Map(
      (exportContractOf(state.exported)?.env ?? []).map((variable) => [variable.name, variable]),
    );
    for (const variable of state.variables) {
      const taken = holders.get(variable.source);
      if (taken !== undefined)
        throw new ImportConflictError({
          name: variable.source,
          owners: [taken, owner],
          fix: `Read it under another name: env: { ${variable.name}: envVar.secret("<NAME>") } in the importService call of ${service}.`,
        });
      holders.set(variable.source, owner);
      const kind = kinds.get(variable.name);
      added[variable.source] = builderFor(kind, variable.required).description(
        `Read by ${owner} as ${variable.name}.`,
      );
    }
  }
  return defineEnv({ ...definition.shape, ...added } as EnvShape) as unknown as EnvDefinition<S>;
}

/**
 * The imports the given descriptors belong to.
 * @param descriptors - Bound descriptors, such as the runtime manifest's targets.
 * @returns Each import once, with its application service name.
 * @experimental
 */
export function importsAmong(descriptors: Iterable<unknown>): ReadonlyMap<ImportState, string> {
  const imports = new Map<ImportState, string>();
  for (const descriptor of descriptors) {
    const found = ownerOf(descriptor);
    if (found !== undefined) imports.set(found.state, found.service);
  }
  return imports;
}

/**
 * The mounted service that RelKit ships itself.
 * @param descriptors - Bound descriptors, such as the runtime manifest's targets.
 * @returns Its import; undefined for an application that mounts none.
 * @experimental
 */
export function builtInAmong(descriptors: Iterable<unknown>): ImportState | undefined {
  return [...importsAmong(descriptors).keys()].find(({ packageName }) =>
    isBuiltInPackage(packageName),
  );
}

/**
 * A member of a service RelKit ships, found by its name in the export.
 * @param packageName - Its name there, such as `notifications.accept`.
 * @param descriptors - Bound descriptors of its kind.
 * @returns The mounted member with the options of its mount; undefined when no service has it.
 * @experimental
 */
export function builtInMemberOf(
  packageName: string,
  descriptors: Iterable<object>,
): { readonly descriptor: object; readonly props: ImportState["props"] } | undefined {
  for (const descriptor of descriptors) {
    const state = ownerOf(descriptor)?.state;
    if (state === undefined || !isBuiltInPackage(state.packageName)) continue;
    const members = [...(state.made?.members.values() ?? [])];
    const found = members.find((member) => member.descriptor === descriptor);
    if (found?.packageName === packageName) return { descriptor, props: state.props };
  }
  return undefined;
}

/** The import a descriptor, or the target that holds one, belongs to. */
function ownerOf(value: unknown): ImportedVariables | undefined {
  if (value === null || typeof value !== "object") return undefined;
  const inner = (value as { readonly descriptor?: unknown }).descriptor;
  return (
    owners.get(value) ??
    (inner !== null && typeof inner === "object" ? owners.get(inner) : undefined)
  );
}

/**
 * A builder of the contract's kind: with the package's default, else optional unless the import
 * requires it.
 */
function builderFor(variable: ExportEnvVariable | undefined, required: boolean) {
  const builder = kindBuilder(variable);
  if (variable?.default !== undefined) return builder.default(variable.default);
  return required ? builder : builder.optional();
}

/** The builder that parses a kind the contract records. */
function kindBuilder(variable: ExportEnvVariable | undefined): EnvBuilder<unknown> {
  const type = variable?.type ?? "string";
  const values = variable?.values;
  if (type.includes("secret")) return envVar.secret();
  if (type === "number") return envVar.number();
  if (type === "boolean") return envVar.boolean();
  if (type === "port") return envVar.port();
  if (type === "url") return envVar.url();
  if (type === "json") return envVar.json();
  if (type === "literal" && values !== undefined && values.length > 0)
    return envVar.literal(...(values as [string, ...string[]]));
  return envVar.string();
}
