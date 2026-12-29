/**
 * What the application's generated graph says about one import (design D28 and D29, Labs): which
 * of the application's nodes name each member, and which entry each requirement is bound to. The
 * graph is `.relkit/generated/application.graph.json`, which `relkit check` writes; nothing here
 * runs the check or reads the application's code.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { failWith, recordOf } from "../cli-failure.js";
import { CliFileSystem } from "../services/filesystem.service.js";

/**
 * The graph file `relkit check` writes.
 * @experimental
 */
export const GRAPH_FILE = ".relkit/generated/application.graph.json";

/**
 * The entry one requirement of an import is bound to.
 * @experimental
 */
export interface ImportBinding {
  /** The requirement kind, such as `cache`. */
  readonly kind: string;
  /** Its logical label, `default` when the package names none. */
  readonly label: string;
  /** The application's entry, or database service, it uses. */
  readonly entry: string;
}

/** A graph node, as far as it is read here. */
interface GraphNode {
  readonly id: string;
  readonly kind: string;
  readonly domainId?: string;
  readonly profile?: unknown;
  readonly dependencies?: unknown;
  readonly publishes?: unknown;
  readonly import?: { readonly packageName?: string };
  readonly imported?: { readonly bindings?: readonly ImportBinding[] };
}

/** The graph, as far as it is read here. */
interface Graph {
  readonly nodes?: readonly GraphNode[];
  readonly edges?: readonly { readonly from: string; readonly kind: string; readonly to: string }[];
}

/** The requirement kind each member kind's entry serves. */
const REQUIREMENT_OF: Readonly<Record<string, string>> = {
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
 * Reads the application's generated graph.
 * @param projectRoot - The application root.
 * @returns The graph, or none before the first `relkit check`. A graph that is not JSON fails.
 * @experimental
 */
export const applicationGraphEffect = Effect.fn("Imports.applicationGraph")(function* (
  projectRoot: string,
) {
  const files = yield* CliFileSystem;
  const file = join(projectRoot, GRAPH_FILE);
  if (!(yield* files.exists(file))) return Option.none<Graph>();
  const text = yield* files.readText(file);
  const graph = yield* Effect.try({
    try: () => JSON.parse(text) as Graph,
    catch: (error) =>
      failWith({
        code: "RELKIT_GRAPH_INVALID",
        message: `${GRAPH_FILE} is not valid JSON.`,
        causes: [recordOf(error, "RELKIT_GRAPH_INVALID")],
        fix: { text: "Write it again:", command: "relkit check" },
      }),
  });

  return Option.some(graph);
});

/**
 * Finds the application's nodes that name each member of an import.
 * @param graph - The application's graph.
 * @param service - The import's service name, its folder in camelCase.
 * @returns For a member's name in the package (`moyasar.refund`), the IDs of the application's
 *   nodes outside the import that depend on it, publish it or have an edge to it, sorted.
 * @experimental
 */
export function memberUsage(
  graph: Graph,
  service: string,
): (packageName: string) => readonly string[] {
  const nodes = graph.nodes ?? [];
  const own = (node: GraphNode) => node.id === service || node.domainId === service;
  const byPackageName = new Map<string, string>();
  for (const node of nodes)
    if (node.domainId === service && node.import?.packageName !== undefined)
      byPackageName.set(node.import.packageName, node.id);
  const outside = new Set(nodes.filter((node) => !own(node)).map((node) => node.id));
  const users = new Map<string, Set<string>>();
  const add = (target: string, user: string) =>
    users.set(target, (users.get(target) ?? new Set()).add(user));
  for (const node of nodes)
    if (outside.has(node.id))
      for (const target of stringsIn([node.dependencies, node.publishes])) add(target, node.id);
  for (const edge of graph.edges ?? []) if (outside.has(edge.from)) add(edge.to, edge.from);
  return (packageName) => {
    const word = packageName.slice(packageName.indexOf(".") + 1);
    const ids = [byPackageName.get(packageName), `${service}.${word}`];
    const found = new Set(
      ids.flatMap((id) => (id === undefined ? [] : [...(users.get(id) ?? [])])),
    );
    return [...found].sort();
  };
}

/**
 * The entry each requirement of an import is bound to, as the check bound it. The service node's
 * `imported.bindings` are used when the graph has them; else each member node of the import gives
 * the entry its `profile`, its `uses-provider-profile` edge or its `uses-database` edge names.
 * @param graph - The application's graph.
 * @param service - The import's service name.
 * @returns The bindings, sorted by kind, label and entry.
 * @experimental
 */
export function importBindings(graph: Graph, service: string): readonly ImportBinding[] {
  const nodes = graph.nodes ?? [];
  const recorded = nodes.find((node) => node.id === service)?.imported?.bindings;
  if (recorded !== undefined) return sortBindings([...recorded]);
  const members = new Map(
    nodes.filter((node) => node.domainId === service && node.import).map((node) => [node.id, node]),
  );
  const found = new Map<string, ImportBinding>();
  const bind = (kind: string | undefined, entry: string) => {
    if (kind !== undefined) found.set(`${kind}\u0000${entry}`, { kind, label: "default", entry });
  };
  for (const node of members.values())
    if (typeof node.profile === "string") bind(REQUIREMENT_OF[node.kind], node.profile);
  for (const edge of graph.edges ?? []) {
    const member = members.get(edge.from);
    if (member === undefined) continue;
    if (edge.kind === "uses-provider-profile")
      bind(REQUIREMENT_OF[member.kind], edge.to.split(".").slice(2).join("."));
    if (edge.kind === "uses-database") bind("database", edge.to);
  }
  return sortBindings([...found.values()]);
}

/** Sorts bindings by kind, label and entry. */
function sortBindings(bindings: ImportBinding[]): readonly ImportBinding[] {
  return bindings.sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) ||
      a.label.localeCompare(b.label) ||
      a.entry.localeCompare(b.entry),
  );
}

/** Every string in nested arrays and objects. */
function stringsIn(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  if (globalThis.Array.isArray(value)) return value.flatMap(stringsIn);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(stringsIn);
  return [];
}
