/**
 * `importService` (design D7, D8, D9 and D20, Labs): an application's `src/services/<folder>/service.ts`
 * mounts a built export with `export const <folder> = importService(exported, options)`. The result
 * is a service descriptor whose members are instances of the export's members, plus one private
 * function per hook, made when the service is named: by the generated manifest's binding at run time,
 * by the check through `importedMembersOf`. Each instance is reached as a property of the descriptor,
 * `"<kind>:<word>"` or `"hook:<word>"`, which the compiler records and the manifest binds. Everything
 * an import needs is kept on its own descriptor, so two applications in one process never share one.
 */
import { Cause, Effect, Exit } from "effect";
import { createDescriptorBase } from "../contracts/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import {
  createUnboundIdentity,
  getDescriptorIdentity,
  isUnboundIdentityValue,
} from "../invocation/identity-resolve.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { exportContractOf } from "./export-contract.js";
import { exportMembersOf, type ExportMember } from "./export-members.js";
import { isExportedService } from "./export-service.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import { checkImportEffect } from "./import-checks.js";
import { packageContext } from "./import-context.js";
import { ImportConflictError, ImportContractVersionError } from "./import-errors.js";
import { recordImportMember } from "./import-env.js";
import { boundEntitiesOf } from "./import-entities.js";
import { hookMembers } from "./import-hooks.js";
import { instantiateMember } from "./import-instance.js";
import { byCodeUnit, renamed } from "./import-names.js";
import type { ImportOptions } from "./import-options.types.js";
import type { ImportedMember, ImportNameMap, ImportState } from "./import-state.types.js";
import { SERVICE_LIST_KEYS } from "./service-lists.js";

/** The contract format this copy of relkit reads; `relkit build` writes the same. */
const CONTRACT_FORMAT = 1;

/**
 * What `importService` returns: a service of this application holding the export's members.
 * @typeParam Exported - The imported export.
 * @experimental
 */
export interface ImportedService<Exported extends ExportedServiceAny = ExportedServiceAny> {
  readonly kind: "service";
  /** Type only: the export, for the generated registry. */
  readonly "~imported"?: Exported;
}

const states = sharedAcrossCopies(
  "imported-service-states@2",
  () => new WeakMap<object, ImportState>(),
);

/**
 * Mounts a built export as a service of this application, named by its folder.
 * @param exported - The default export of a package's `export.ts`, as built by `relkit build`.
 * @param options - Props, hooks, entries, variables and access rules for this import.
 * @returns A service descriptor holding an instance of every member.
 * @throws TypeError when the value is not a built export; one of the coded import errors when the
 *   options do not match the export.
 * @example
 * ```ts
 * import { importService, type ExportedServiceAny } from "relkit/services";
 * // In service.ts: export const payments = importService(moyasar, { ... }),
 * // with moyasar from the package: import { moyasar } from "@acme/moyasar";
 * export const mountPayments = (moyasar: ExportedServiceAny) =>
 *   importService(moyasar, {
 *     props: { callbackUrl: "https://shop.example.com/paid" },
 *     hooks: {},
 *   });
 * ```
 * @experimental
 */
export function importService<const Exported extends ExportedServiceAny>(
  exported: Exported,
  ...options: {} extends ImportOptions<Exported>
    ? [options?: ImportOptions<Exported>]
    : [options: ImportOptions<Exported>]
): ImportedService<Exported>;
export function importService(exported: unknown, options: unknown = {}): object {
  if (!isExportedService(exported))
    throw new TypeError("importService takes the default export of a package's export.ts.");
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("importService options must be an object.");
  const version = exportContractOf(exported)?.formatVersion;
  if (version !== undefined && version !== CONTRACT_FORMAT)
    throw new ImportContractVersionError({ found: version, expected: CONTRACT_FORMAT });
  // Entities are not members: they join the bound database service (`bindImportDatabases`).
  const members = exportMembersOf(exported)?.filter((member) => member.kind !== "entity");
  if (members === undefined)
    throw new TypeError(
      "This export has no members to import: import the package's built dist/, which relkit build writes.",
    );
  const given = options as Readonly<Record<string, unknown>>;
  const exit = Effect.runSyncExit(checkImportEffect(exported, given));
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
  const checked = exit.value;

  const descriptor: Record<string, unknown> = {
    ...createDescriptorBase("service", createUnboundIdentity(), {}),
  };
  for (const list of SERVICE_LIST_KEYS)
    Object.defineProperty(descriptor, list, {
      enumerable: false,
      get: () => {
        const id = getDescriptorIdentity(descriptor);
        if (isUnboundIdentityValue(id)) return [];
        return importedListsOf(descriptor, nameOfStoredId(id))[list];
      },
    });
  for (const key of [...members.map(memberKey), ...Object.keys(exported.hooks).map(hookKey)])
    Object.defineProperty(descriptor, key, {
      enumerable: false,
      get: () => instanceOf(descriptor, key),
    });
  states.set(descriptor, { exported, options: given, members, ...checked });
  return Object.freeze(descriptor);
}

/**
 * Whether a value was made by `importService`.
 * @param value - A candidate export of `service.ts`.
 * @returns True for an import.
 * @experimental
 */
export function isImportedService(value: unknown): value is object {
  return value !== null && typeof value === "object" && states.has(value);
}

/**
 * What an import was given and resolved when its `service.ts` loaded.
 * @param descriptor - What `importService` returned.
 * @returns The import; undefined for any other value.
 * @experimental
 */
export function importStateOf(descriptor: object): Readonly<ImportState> | undefined {
  return states.get(descriptor);
}

/**
 * The members of an import made under a service name; the same objects on every call.
 * @param descriptor - What `importService` returned.
 * @param name - The application's service name, `<folder>` in camelCase.
 * @returns Each member and hook function, sorted by key.
 * @throws TypeError when the value is not an import, or was made under another name;
 *   `ImportConflictError` when a hook has the word of a member.
 * @experimental
 */
export function importedMembersOf(descriptor: object, name: string): readonly ImportedMember[] {
  const state = states.get(descriptor);
  if (state === undefined) throw new TypeError("The value is not an imported service.");
  if (state.made !== undefined) {
    if (state.made.name !== name)
      throw new TypeError(`This import is ${state.made.name}; it cannot also be ${name}.`);
    return [...state.made.members.values()];
  }
  const packageService = packageServiceOf(state, name);
  const map: ImportNameMap = new Map([[packageService, name]]);
  const plan = {
    map,
    names: new Map(state.members.map((member) => [member.descriptor, member.name])),
    wrap: (context: unknown) =>
      packageContext(context, {
        map,
        service: name,
        packageService,
        props: state.props,
        variables: state.variables,
        hooks: Object.keys(state.exported.hooks),
        entities: () => boundEntitiesOf(state),
      }),
    access: state.access,
    options: state.options,
  };
  const made = new Map<string, ImportedMember>();
  for (const member of [...state.members].sort((a, b) => byCodeUnit(memberKey(a), memberKey(b))))
    made.set(memberKey(member), {
      key: memberKey(member),
      kind: member.kind,
      packageName: member.name,
      name: String(renamed(member.name, map)),
      descriptor: instantiateMember(member, plan),
    });
  for (const hook of hookMembers(state, name, packageService)) {
    const taken = [...made.values()].find((member) => member.name === hook.name);
    if (taken !== undefined)
      throw new ImportConflictError({
        name: hook.name,
        owners: [`the ${taken.kind} ${taken.packageName}`, `the hook ${hook.packageName}`],
        fix: `Ask the author of ${state.packageName} to rename one of them.`,
      });
    made.set(hook.key, hook);
  }
  for (const member of made.values()) recordImportMember(member.descriptor, name, state);
  state.made = { name, members: made };
  return [...made.values()];
}

/**
 * The member lists of an import under a service name: the export's service lists, renamed.
 * @param descriptor - What `importService` returned.
 * @param name - The application's service name.
 * @returns Each list the export's service declares, such as its public `functions`.
 * @throws TypeError when the value is not an import.
 * @experimental
 */
export function importedListsOf(
  descriptor: object,
  name: string,
): Readonly<Partial<Record<(typeof SERVICE_LIST_KEYS)[number], readonly string[]>>> {
  const state = states.get(descriptor);
  if (state === undefined) throw new TypeError("The value is not an imported service.");
  const service = state.exported.service as unknown as Readonly<Record<string, unknown>>;
  const map: ImportNameMap = new Map([[packageServiceOf(state, name), name]]);
  const lists = SERVICE_LIST_KEYS.filter((list) => Array.isArray(service[list])).map((list) => [
    list,
    Object.freeze(
      (service[list] as readonly unknown[]).map((entry) => String(renamed(entry, map))),
    ),
  ]);
  return Object.freeze(Object.fromEntries(lists));
}

/** The instance behind a key, made under the name the descriptor is bound to. */
function instanceOf(descriptor: object, key: string): object {
  const id = getDescriptorIdentity(descriptor);
  if (isUnboundIdentityValue(id))
    throw new TypeError("An imported service's members are reached once the service is bound.");
  const member = importedMembersOf(descriptor, nameOfStoredId(id)).find(
    (entry) => entry.key === key,
  );
  if (member === undefined) throw new TypeError(`The import has no member ${key}.`);
  return member.descriptor;
}

/** The package's service name: the service part of its members' names. */
function packageServiceOf(state: ImportState, fallback: string): string {
  const first: ExportMember | undefined = state.members[0];
  return first === undefined ? fallback : first.name.slice(0, first.name.indexOf("."));
}

/** The property that holds a member: its kind and its word. */
function memberKey(member: ExportMember): string {
  return `${member.kind}:${member.name.slice(member.name.indexOf(".") + 1)}`;
}

/** The property that holds a hook's function. */
function hookKey(word: string): string {
  return `hook:${word}`;
}
