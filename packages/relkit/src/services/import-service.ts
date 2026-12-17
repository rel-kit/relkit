/**
 * `importService` (design D8 and D9, Labs): an application's `src/services/<folder>/service.ts`
 * mounts a built export with `export const <folder> = importService(exported, options)`. The result
 * is a service descriptor whose members are instances of the export's members, made when the service
 * is named: by the generated manifest's binding at run time, by the check through `importedMembersOf`.
 * Each instance is reached as a property of the descriptor, `"<kind>:<word>"`, which the compiler
 * records and the manifest binds. The export's own descriptors are never bound.
 */
import { createDescriptorBase } from "../contracts/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import {
  createUnboundIdentity,
  getDescriptorIdentity,
  isUnboundIdentityValue,
} from "../invocation/identity-resolve.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { exportContractOf } from "./export-contract.js";
import { checkImportOptions } from "./import-checks.js";
import { exportMembersOf, isFromOtherRuntimeCopy, type ExportMember } from "./export-members.js";
import { isExportedService } from "./export-service.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import { packageContext } from "./import-context.js";
import { instantiateMember, renamed, type ImportNameMap } from "./import-instance.js";
import { SERVICE_LIST_KEYS } from "./service-lists.js";
import { recordImport } from "./import-records.js";
import type { ImportOptions } from "./import-options.types.js";
import { ImportValueError } from "./import-runtime.js";

/** The contract format this copy of relkit reads; `relkit build` writes the same. */
const CONTRACT_FORMAT = 1;

/**
 * One member of an import as the compiler and the manifest read it.
 * @experimental
 */
export interface ImportedMember {
  /** The property of the import's descriptor that holds it, `"<kind>:<word>"`. */
  readonly key: string;
  /** Its kind, such as `function`. */
  readonly kind: string;
  /** Its name in the package, such as `moyasar.charge`. */
  readonly packageName: string;
  /** Its name in the application, such as `payments.charge`. */
  readonly name: string;
  /** The instance. */
  readonly descriptor: object;
}

interface ImportState {
  readonly exported: ExportedServiceAny;
  readonly options: Readonly<Record<string, unknown>>;
  readonly members: readonly ExportMember[];
  made?: { readonly name: string; readonly members: ReadonlyMap<string, ImportedMember> };
}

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
  "imported-service-states@1",
  () => new WeakMap<object, ImportState>(),
);

/**
 * Mounts a built export as a service of this application, named by its folder.
 * @param exported - The default export of a package's `export.ts`, as built by `relkit build`.
 * @param options - Props, hooks, entries, variables and access rules for this import.
 * @returns A service descriptor holding an instance of every member.
 * @throws TypeError when the value is not an export, or the export was not built.
 * @example
 * ```ts
 * import { moyasar } from "relkit-moyasar";
 * import { importService } from "relkit/services";
 * export const payments = importService(moyasar, { props: { currency: "SAR" } });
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
    throw new ImportValueError({
      code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
      detail: `The export's contract has format ${version}; this relkit reads format ${CONTRACT_FORMAT}. Upgrade relkit, or install a version of the package built for this one.`,
    });
  if (isFromOtherRuntimeCopy(exported))
    throw new ImportValueError({
      code: "RELKIT_SERVICE_IMPORT_RUNTIME_COPY",
      detail: `The package installs its own relkit instead of the application's. Declare relkit as a peer dependency of the package and install it once.`,
    });
  const members = exportMembersOf(exported);
  if (members === undefined)
    throw new TypeError(
      "This export has no members to import: import the package's built dist/, which relkit build writes.",
    );
  checkImportOptions(exported, options as Readonly<Record<string, unknown>>);
  const descriptor: Record<string, unknown> = {
    ...createDescriptorBase("service", createUnboundIdentity(), {}),
  };
  for (const list of SERVICE_LIST_KEYS)
    Object.defineProperty(descriptor, list, {
      enumerable: false,
      get: () => {
        const id = getDescriptorIdentity(descriptor);
        return isUnboundIdentityValue(id)
          ? []
          : importedListsOf(descriptor, nameOfStoredId(id))[list];
      },
    });
  for (const member of members) {
    const key = memberKey(member);
    Object.defineProperty(descriptor, key, {
      enumerable: false,
      get: () => instanceOf(descriptor, key),
    });
  }
  states.set(descriptor, {
    exported,
    options: options as Readonly<Record<string, unknown>>,
    members,
  });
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
 * The members of an import made under a service name; the same objects on every call.
 * @param descriptor - What `importService` returned.
 * @param name - The application's service name, `<folder>` in camelCase.
 * @returns Each member, sorted by key.
 * @throws TypeError when the value is not an import, or was made under another name.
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
  const packageName = state.members[0]?.name.split(".")[0] ?? name;
  const map: ImportNameMap = new Map([[packageName, name]]);
  recordImport({ name, packageName, exported: state.exported, options: state.options, map });
  const made = new Map<string, ImportedMember>();
  for (const member of [...state.members].sort((a, b) => memberKey(a).localeCompare(memberKey(b))))
    made.set(memberKey(member), {
      key: memberKey(member),
      kind: member.kind,
      packageName: member.name,
      name: `${name}${member.name.slice(member.name.indexOf("."))}`,
      descriptor: instantiateMember(member, map, (context) => packageContext(context, map)),
    });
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
  const packageName = state.members[0]?.name.split(".")[0] ?? name;
  const map: ImportNameMap = new Map([[packageName, name]]);
  const lists: Partial<Record<(typeof SERVICE_LIST_KEYS)[number], readonly string[]>> = {};
  for (const list of SERVICE_LIST_KEYS)
    if (Array.isArray(service[list]))
      lists[list] = Object.freeze(
        (service[list] as readonly unknown[]).map((entry) => String(renamed(entry, map))),
      );
  return Object.freeze(lists);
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

/** The property that holds a member: its kind and its word. */
function memberKey(member: ExportMember): string {
  return `${member.kind}:${member.name.slice(member.name.indexOf(".") + 1)}`;
}
