/**
 * Mounting an export as a service (design D7, D8, D9 and D20, Labs), shared by `importService` and by
 * the calls that mount a service RelKit ships. The result is a service descriptor whose members are
 * instances of the export's members, plus one private function per hook, made when the service is
 * named: by the generated manifest's binding at run time, by the check through `importedMembersOf`.
 * Each instance is reached as a property of the descriptor, `"<kind>:<word>"` or `"hook:<word>"`,
 * which the compiler records and the manifest binds. Everything a mount needs is kept on its own
 * descriptor, so two applications in one process never share one.
 */
import { Cause, Effect, Exit } from "effect";
import { createDescriptorBase } from "../contracts/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import {
  createUnboundIdentity,
  getDescriptorIdentity,
  isUnboundIdentityValue,
} from "../invocation/identity-resolve.js";
import { exportContractOf } from "./export-contract.js";
import { exportMembersOf, type ExportMember } from "./export-members.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import { checkImportEffect } from "./import-checks.js";
import { packageContext } from "./import-context.js";
import { ImportConflictError, ImportContractVersionError } from "./import-errors.js";
import { recordImportMember } from "./import-env.js";
import { boundEntitiesOf } from "./import-entities.js";
import { hookMembers } from "./import-hooks.js";
import { instantiateMember } from "./import-instance.js";
import { byCodeUnit, renamed } from "./import-names.js";
import { siblingsOf } from "./import-siblings.js";
import type { ImportedMember, ImportNameMap, ImportState } from "./import-state.types.js";
import { importStateOf, keepImportState, ownImportStateOf } from "./import-states.js";
import { SERVICE_LIST_KEYS } from "./service-lists.js";
import { validatedTestProps } from "./service-test-values.js";

/** The contract format this copy of relkit reads; `relkit build` writes the same. */
const CONTRACT_FORMAT = 1;

/**
 * Mounts an export under the folder that will name it.
 * @param exported - An export with its members attached.
 * @param options - Props, hooks, entries, variables and access rules for this mount.
 * @param settings - Values the mounting call keeps for its own members, which are not props; a
 *   member reads them with `mountSettingsOf`.
 * @returns A frozen service descriptor holding an instance of every member.
 * @throws TypeError when the export has no members; one of the coded import errors when the options
 *   do not match the export.
 * @experimental
 */
export function mountExport(
  exported: ExportedServiceAny,
  options: Readonly<Record<string, unknown>>,
  settings?: object,
): object {
  const version = exportContractOf(exported)?.formatVersion;
  if (version !== undefined && version !== CONTRACT_FORMAT)
    throw new ImportContractVersionError({ found: version, expected: CONTRACT_FORMAT });
  // Entities are not members: they join the bound database service (`bindImportDatabases`).
  const members = exportMembersOf(exported)?.filter((member) => member.kind !== "entity");
  if (members === undefined)
    throw new TypeError(
      "This export has no members to import: import the package's built dist/, which relkit build writes.",
    );
  const exit = Effect.runSyncExit(checkImportEffect(exported, options));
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
  keepImportState(descriptor, { exported, options, members, settings, ...checked });
  return Object.freeze(descriptor);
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
  const state = ownImportStateOf(descriptor);
  if (state === undefined) throw new TypeError("The value is not an imported service.");
  if (state.made !== undefined) {
    if (state.made.name !== name)
      throw new TypeError(`This import is ${state.made.name}; it cannot also be ${name}.`);
    return [...state.made.members.values()];
  }
  const packageService = packageServiceOf(state, name);
  const map: ImportNameMap = new Map([[packageService, name], ...siblingsOf(state, name)]);
  const plan = {
    map,
    names: new Map(state.members.map((member) => [member.descriptor, member.name])),
    wrap: (context: unknown) =>
      packageContext(context, {
        map,
        service: name,
        packageService,
        props: state.props,
        testProps: (given) => validatedTestProps(state.exported, given, state.packageName),
        variables: state.variables,
        hooks: Object.keys(state.exported.hooks),
        entities: () => boundEntitiesOf(state),
        settings: state.settings,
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
  const state = importStateOf(descriptor);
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
