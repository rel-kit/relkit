/**
 * Renders the `Relkit.Names` namespace of `context-registry.d.ts` (design D4): one sorted interface
 * per kind keyed by name, each entry the descriptor's type, plus `PublicFunctions`. Two IDs of one
 * kind with one name are a collision; neither gets an entry, and both keep working by ID.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { identityKey } from "./context-registry-identities.js";
import { isDatabaseService } from "./context-registry-capabilities.js";

/** The `Relkit.Names` interface of each descriptor kind, in the order they are written. */
export const NAMES_INTERFACES: readonly (readonly [string, string])[] = [
  ["Agents", "agent"],
  ["Buckets", "bucket"],
  ["Caches", "cache"],
  ["Channels", "channel"],
  ["Constants", "constants"],
  ["Emails", "email"],
  ["Errors", "error"],
  ["Events", "event"],
  ["Functions", "function"],
  ["Jobs", "job"],
  ["Middleware", "middleware"],
  ["Notifications", "notification"],
  ["Pdfs", "pdf"],
  ["Prompts", "prompt"],
  ["Services", "service"],
  ["Tasks", "task"],
  ["Tools", "tool"],
  ["Transforms", "transform"],
];

/** One descriptor under its name. */
export interface NameEntry {
  readonly kind: string;
  readonly name: string;
  readonly id: string;
  readonly entry: ExtractedDescriptor;
}

/** The names of an application, and the collisions left out of them. */
export interface ApplicationNames {
  readonly entries: readonly NameEntry[];
  /** Each colliding name, with the descriptors that share it. */
  readonly collisions: readonly (readonly NameEntry[])[];
}

/**
 * Collects every descriptor's name, one entry per ID, and the names two IDs of one kind share.
 * @param descriptors - Extracted descriptors of the application.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns Entries without collisions, sorted by kind and name, and the collisions.
 */
export function applicationNames(
  descriptors: readonly ExtractedDescriptor[],
  identities?: ReadonlyMap<string, string>,
): ApplicationNames {
  const kinds = new Set(NAMES_INTERFACES.map(([, kind]) => kind));
  const byName = new Map<string, NameEntry[]>();
  for (const entry of descriptors) {
    const kind = entry.descriptor.kind;
    if (!kinds.has(kind)) continue;
    const id =
      identities?.get(identityKey(entry.reference.module, entry.exportName)) ?? entry.descriptor.id;
    // A job stored under its bare `name` has no service, so it has no name; the runtime records none either.
    if (id.startsWith("unbound.") || (kind === "job" && !id.includes("."))) continue;
    const name = nameOfStoredId(id);
    const key = `${kind}\0${name}`;
    const named = byName.get(key) ?? [];
    if (!named.some((other) => other.id === id)) named.push({ kind, name, id, entry });
    byName.set(key, named);
  }
  const groups = [...byName.values()].sort(
    (left, right) =>
      left[0]!.kind.localeCompare(right[0]!.kind) || left[0]!.name.localeCompare(right[0]!.name),
  );
  const merged = withServiceClashes(groups);
  return {
    entries: merged.filter((group) => group.length === 1).map((group) => group[0]!),
    collisions: merged.filter((group) => group.length > 1),
  };
}

/**
 * Joins a name to the descriptor whose whole name is its service (`orders` beside `orders.prices`):
 * the handle cannot nest that service, so neither is in `Relkit.Names`. Both still work by ID.
 */
function withServiceClashes(groups: readonly NameEntry[][]): readonly (readonly NameEntry[])[] {
  const plain = new Map<string, NameEntry[]>();
  for (const group of groups)
    if (group.length === 1 && !group[0]!.name.includes("."))
      plain.set(`${group[0]!.kind}\0${group[0]!.name}`, group);
  const clashed = new Set<NameEntry[]>();
  const joined = new Map<NameEntry[], NameEntry[]>();
  for (const group of groups) {
    const entry = group[0]!;
    const dot = entry.name.indexOf(".");
    const owner = dot > 0 ? plain.get(`${entry.kind}\0${entry.name.slice(0, dot)}`) : undefined;
    if (owner === undefined || group.length > 1) continue;
    clashed.add(group).add(owner);
    joined.set(owner, [...(joined.get(owner) ?? [owner[0]!]), entry]);
  }
  return [...groups.filter((group) => !clashed.has(group)), ...joined.values()];
}

/**
 * Renders `namespace Names` for the `Relkit` namespace.
 * @param names - The application's names.
 * @param importType - Renders an entry's type import.
 * @param publicFunctions - `<module>\0<export name>` keys of public functions.
 * @returns Declaration lines, indented for `declare global { namespace Relkit {`.
 */
export function nameRegistries(
  names: ApplicationNames,
  importType: (entry: ExtractedDescriptor) => string,
  publicFunctions: ReadonlySet<string> = new Set(),
): readonly string[] {
  const line = ({ name, entry }: NameEntry) =>
    `        readonly ${JSON.stringify(name)}: ${importType(entry)};`;
  const section = (title: string, entries: readonly NameEntry[]) => [
    `      interface ${title} {`,
    ...entries.map(line),
    "      }",
  ];
  return [
    "    namespace Names {",
    ...NAMES_INTERFACES.flatMap(([title, kind]) => {
      const named = names.entries.filter((entry) => entry.kind === kind);
      // Labs: an application without a notification keeps the file it had.
      return kind === "notification" && named.length === 0 ? [] : section(title, named);
    }),
    ...section("Databases", databaseNames(names.entries)),
    "      interface Listed {",
    ...listedServices(names.entries),
    "      }",
    ...section(
      "PublicFunctions",
      names.entries.filter(
        ({ kind, entry }) =>
          kind === "function" &&
          publicFunctions.has(identityKey(entry.reference.module, entry.exportName)),
      ),
    ),
    "    }",
  ];
}

/**
 * The database names a list may give (design D3): each database service by its name, and
 * `database` for the default one, which the context gives as `context.database`.
 * @param entries - The application's names.
 * @returns Entries keyed by database name.
 */
function databaseNames(entries: readonly NameEntry[]): readonly NameEntry[] {
  const services = entries.filter(
    ({ kind, entry }) => kind === "service" && isDatabaseService(entry),
  );
  const primary = services.find(({ entry }) => isDatabaseService(entry, true)) ?? services[0];
  const named = services.filter(({ name }) => name !== "database");
  return [...(primary === undefined ? [] : [{ ...primary, name: "database" }]), ...named];
}

/** The kinds a service can list. */
const LISTED = ["functions", "events", "tasks", "jobs"] as const;

/**
 * What each list-form service lists (design D5), as names only.
 * @param entries - The application's names.
 * @returns One line per list-form service.
 */
function listedServices(entries: readonly NameEntry[]): readonly string[] {
  return entries.flatMap(({ kind, name, entry }) => {
    const metadata = kind === "service" ? entry.descriptor.metadata : undefined;
    const lists = LISTED.flatMap((key) => {
      const list = isRecord(metadata) ? metadata[key] : undefined;
      if (!Array.isArray(list)) return [];
      const names = list.filter((item): item is string => typeof item === "string");
      return [
        `readonly ${key}: ${names.length === 0 ? "never" : names.map((item) => JSON.stringify(item)).join(" | ")}`,
      ];
    });
    return lists.length === 0
      ? []
      : [`        readonly ${JSON.stringify(name)}: { ${lists.join("; ")} };`];
  });
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;
