/**
 * Whether the application can serve what its imports need (design D10 and D11, Labs). For each kind
 * an import's contract requires, the application needs an entry: the one the import names for the
 * kind or for each label, else one entry, else its `default` entry. `relkit check` and startup run
 * the same rule, so an application that skips type-checking cannot start with an unmet requirement.
 * The database kind is checked where an import is bound to a database service
 * (`bindApplicationDatabases` in `import-database.ts`), which startup, the test harness and
 * `relkit db migrate` call.
 */
import { exportContractOf } from "./export-contract.js";
import { importsAmong } from "./import-env.js";

/**
 * One import as the rule reads it.
 * @experimental
 */
export interface ImportRequirementInput {
  /** The application's service name. */
  readonly service: string;
  /** The package's name. */
  readonly packageName: string;
  /** The contract's requirements, each kind with its labels. */
  readonly requirements: readonly { readonly kind: string; readonly labels: readonly string[] }[];
  /** The options given to `importService`, which name entries by kind. */
  readonly options: Readonly<Record<string, unknown>>;
}

/**
 * A requirement the application does not meet.
 * @experimental
 */
export interface ImportRequirementIssue {
  /** The import's requirement, a choice among several entries, or the built-in service's database. */
  readonly code:
    | "RELKIT_SERVICE_IMPORT_REQUIREMENT"
    | "RELKIT_CONNECTION_REQUIRED"
    | "RELKIT_NOTIFICATION_DATABASE";
  /** The import's service name. */
  readonly service: string;
  /** What is missing and how to fix it. */
  readonly message: string;
}

/** Each requirement kind: the option key that names its entry and the capabilities that serve it. */
const KINDS: Readonly<
  Record<string, { readonly key: string; readonly serves: readonly string[] }>
> = {
  cache: { key: "cache", serves: ["cache"] },
  storage: { key: "bucket", serves: ["bucket", "buckets", "storage"] },
  realtime: { key: "realtime", serves: ["realtime"] },
  jobs: { key: "job", serves: ["job", "jobs"] },
  events: { key: "event", serves: ["event", "events"] },
  email: { key: "email", serves: ["email"] },
  model: { key: "model", serves: ["model", "ai"] },
};

/** The requirement kind each member kind brings, as the library build infers it. */
const MEMBER_KINDS: Readonly<Record<string, string>> = {
  cache: "cache",
  bucket: "storage",
  channel: "realtime",
  job: "jobs",
  task: "jobs",
  event: "events",
  email: "email",
  agent: "model",
};

/**
 * The option key that names the entry of a member, such as `realtime` for a channel; a function
 * with an `event` is an event function. None for a member that uses no entry.
 * @param kind - The member's kind.
 * @param options - The options its define function kept.
 * @returns The key, or undefined.
 * @experimental
 */
export function memberEntryKeyOf(
  kind: string,
  options: Readonly<Record<string, unknown>>,
): string | undefined {
  const requirement =
    kind === "function" && options["event"] !== undefined ? "events" : MEMBER_KINDS[kind];
  return requirement === undefined ? undefined : KINDS[requirement]?.key;
}

/**
 * The option key that names a requirement kind's entry, such as `bucket` for `storage`.
 * @param kind - A requirement kind of a contract.
 * @returns The key; the kind itself when it has no other.
 * @experimental
 */
export function connectionKeyOf(kind: string): string {
  return KINDS[kind]?.key ?? kind;
}

/**
 * The requirements of imports the application's entries do not meet.
 * @param imports - The imports.
 * @param entriesOf - The entry names the application declares for a capability.
 * @returns One issue per unmet kind or label; none when every requirement is met.
 * @experimental
 */
export function importRequirementIssues(
  imports: readonly ImportRequirementInput[],
  entriesOf: (capability: string) => readonly string[],
): readonly ImportRequirementIssue[] {
  return imports.flatMap((entry) =>
    entry.requirements.flatMap((requirement): readonly ImportRequirementIssue[] => {
      const kind = KINDS[requirement.kind];
      if (kind === undefined) return [];
      const entries = [...new Set(kind.serves.flatMap((capability) => entriesOf(capability)))];
      const given = entry.options[kind.key];
      if (entries.length === 0)
        return [
          {
            code: "RELKIT_SERVICE_IMPORT_REQUIREMENT",
            service: entry.service,
            message: `The import ${entry.service} (${entry.packageName}) needs a ${requirement.kind} entry and the application has none. Add one to relkit.config.ts.`,
          },
        ];
      return requirement.labels.flatMap((label): readonly ImportRequirementIssue[] => {
        if (boundEntry(given, label, entries) !== undefined) return [];
        return [
          {
            code: "RELKIT_CONNECTION_REQUIRED",
            service: entry.service,
            message: `The import ${entry.service} (${entry.packageName}) needs a ${requirement.kind} entry for ${label}, and ${entries.join(", ")} can serve it. Name one: ${kind.key}: "${entries[0]}" in its importService call.`,
          },
        ];
      });
    }),
  );
}

/**
 * The entry each requirement of an import is bound to, by the rule `importRequirementIssues`
 * checks. The database kind is bound to a service by `chooseImportDatabase` and is left out here.
 * @param entry - The import.
 * @param entriesOf - The entry names the application declares for a capability.
 * @returns One binding per kind and label that an entry serves.
 * @experimental
 */
export function importRequirementBindings(
  entry: ImportRequirementInput,
  entriesOf: (capability: string) => readonly string[],
): readonly { readonly kind: string; readonly label: string; readonly entry: string }[] {
  return entry.requirements.flatMap((requirement) => {
    const kind = KINDS[requirement.kind];
    if (kind === undefined) return [];
    const entries = [...new Set(kind.serves.flatMap((capability) => entriesOf(capability)))];
    const labels = requirement.labels.length === 0 ? ["default"] : requirement.labels;
    return labels.flatMap((label) => {
      const bound = boundEntry(entry.options[kind.key], label, entries);
      return bound === undefined ? [] : [{ kind: requirement.kind, label, entry: bound }];
    });
  });
}

/** The entry a label runs on: the one the import names, else the single entry, else `default`. */
function boundEntry(given: unknown, label: string, entries: readonly string[]): string | undefined {
  const named = typeof given === "string" ? given : labelEntry(given, label);
  if (named !== undefined) return named;
  if (entries.length === 1) return entries[0];
  return entries.includes("default") ? "default" : undefined;
}

/** The entry an option names for a label, when it maps labels. */
function labelEntry(given: unknown, label: string): string | undefined {
  if (given === null || typeof given !== "object") return undefined;
  const entry = (given as Readonly<Record<string, unknown>>)[label];
  return typeof entry === "string" ? entry : undefined;
}

/**
 * The unmet requirements of the imports among bound descriptors, as startup checks them.
 * @param descriptors - Bound descriptors, such as the runtime manifest's targets.
 * @param entriesOf - The entry names the application declares for a capability.
 * @returns One issue per unmet kind or label.
 * @experimental
 */
export function boundImportIssues(
  descriptors: Iterable<unknown>,
  entriesOf: (capability: string) => readonly string[],
): readonly ImportRequirementIssue[] {
  const imports = [...importsAmong(descriptors)].map(([state, service]) => ({
    service,
    packageName: state.packageName,
    requirements: exportContractOf(state.exported)?.requirements ?? [],
    options: state.options,
  }));
  return importRequirementIssues(imports, entriesOf);
}

/**
 * The entry names an application declares for a capability, read from its `defineApp` value, as
 * `relkit check` reads them from the evaluated application.
 * @param application - The value `defineApp` returned.
 * @param capability - A capability, such as `cache` or `bucket`.
 * @returns The entry names, sorted; none when the application declares none.
 * @experimental
 */
export function applicationEntriesOf(application: unknown, capability: string): readonly string[] {
  if (application === null || typeof application !== "object") return [];
  const map: unknown = Reflect.get(application, capability);
  if (map === null || typeof map !== "object") return [];
  const profiles: unknown = Reflect.get(map, "profiles");
  return profiles !== null && typeof profiles === "object" ? Object.keys(profiles).sort() : [];
}
