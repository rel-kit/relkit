/**
 * The facts of an exported service that the library build reads from the checked graph (design D3,
 * D4, Labs): its members by kind, its requirements and drivers, the variables it reads, its entities,
 * its owned middleware and the sibling exports it depends on.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { ExportEnvVariable } from "relkit/services";
import {
  inferExportRequirements,
  type ExportRequirements,
  type RequirementSource,
} from "../compiler/export-requirements.js";

/** A graph node as the build reads it. */
export type LibraryNode = Readonly<Record<string, unknown>> & {
  readonly kind: string;
  readonly id: string;
};

/** The checked graph. */
export interface LibraryGraph {
  readonly nodes: readonly LibraryNode[];
  readonly edges: readonly { readonly from: string; readonly to: string }[];
}

/** The member kinds a contract lists, in order. */
const MEMBER_KINDS = [
  "function",
  "task",
  "job",
  "event",
  "agent",
  "tool",
  "channel",
  "cache",
  "bucket",
  "email",
  "pdf",
  "error",
] as const;

/**
 * The service a node belongs to; the stored ID of a task or job carries a `task.` or `job.` prefix.
 * @param node - A graph node.
 * @returns The stored ID of its service, if any.
 */
export function serviceOf(node: LibraryNode): string | undefined {
  return typeof node["domainId"] === "string" ? node["domainId"] : undefined;
}

/**
 * The name of a member as the package's code writes it, `<service>.<word>`.
 * @param node - A member node.
 * @returns Its name.
 */
export function memberName(node: LibraryNode): string {
  const id = [node["taskId"], node["jobId"]].find((value) => typeof value === "string");
  return nameOfStoredId(typeof id === "string" ? id : node.id);
}

/**
 * The members of a service by kind, sorted by name; functions carry their exposure.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @returns The members of each kind it has.
 */
export function membersOf(
  graph: LibraryGraph,
  service: string,
): Record<string, { readonly name: string; readonly exposure?: string }[]> {
  const members: Record<string, { name: string; exposure?: string }[]> = {};
  for (const kind of MEMBER_KINDS) {
    const found = graph.nodes
      .filter((node) => node.kind === kind && serviceOf(node) === service)
      .map((node) => ({
        name: memberName(node),
        ...(typeof node["exposure"] === "string" ? { exposure: node["exposure"] } : {}),
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    if (found.length > 0) members[kind] = found;
  }
  return members;
}

/**
 * The member modules a built export attaches (design D8): each member of the service, owned
 * middleware included, with its name, kind and source file, so an importing application reaches the member from the export.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @returns Each member with its file, sorted by kind and name, and the names of members without one,
 *   which the build refuses because an importer could not reach them.
 */
export function memberModulesOf(
  graph: LibraryGraph,
  service: string,
): {
  readonly modules: readonly {
    readonly name: string;
    readonly kind: string;
    readonly file: string;
  }[];
  readonly unplaced: readonly string[];
} {
  const members = graph.nodes.filter(
    (node) =>
      ((MEMBER_KINDS as readonly string[]).includes(node.kind) ||
        (node.kind === "middleware" && node["path"] === "")) &&
      serviceOf(node) === service,
  );
  const fileOf = (node: LibraryGraph["nodes"][number]) =>
    (node["source"] as { readonly file?: unknown } | undefined)?.file;
  const modules = members
    .flatMap((node) => {
      const file = fileOf(node);
      return typeof file === "string" ? [{ name: memberName(node), kind: node.kind, file }] : [];
    })
    .sort((left, right) => byCodeUnit(`${left.kind}:${left.name}`, `${right.kind}:${right.name}`));
  const unplaced = members
    .filter((node) => typeof fileOf(node) !== "string")
    .map((node) => memberName(node));
  return { modules, unplaced };
}

/** Orders two strings by code unit, the same in every locale. */
function byCodeUnit(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * What the service needs, inferred from its members in the graph: each node stands for its
 * descriptor, its resolved `profile` for the `connection` it names, and each durable event trigger
 * for the event function it targets.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @returns Its requirements, drivers and the features that narrow them.
 */
export function requirementsOf(graph: LibraryGraph, service: string): ExportRequirements {
  const members = new Map(
    graph.nodes.filter((node) => serviceOf(node) === service).map((node) => [node.id, node]),
  );
  const descriptors: RequirementSource["descriptors"][number][] = [...members.values()].map(
    (node) => ({
      kind: node.kind,
      id: `${service}.${node.id}`,
      value: { ...node, connection: node["profile"], event: undefined },
    }),
  );
  for (const trigger of graph.nodes) {
    const config = trigger["config"] as Readonly<Record<string, unknown>> | undefined;
    if (trigger["triggerType"] !== "event" || config === undefined) continue;
    if (!members.has(String(trigger["targetFunctionId"]))) continue;
    descriptors.push({
      kind: "function",
      id: `${service}.${trigger.id}`,
      value: { event: true, delivery: config["delivery"], connection: config["profile"] },
    });
  }
  return inferExportRequirements({ nodes: graph.nodes, descriptors }, service);
}

/**
 * The entities of the database services the service uses.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @returns Entity names, sorted.
 */
export function entitiesOf(graph: LibraryGraph, service: string): readonly string[] {
  return [...new Set(requirementsOf(graph, service).services.flatMap(entityNames))].sort();
}

/** The entity names of a database service node. */
function entityNames(node: Readonly<Record<string, unknown>>): readonly string[] {
  const capability = node["capability"] as { readonly entities?: unknown } | undefined;
  const entities = Array.isArray(capability?.entities) ? capability.entities : [];
  return entities.flatMap((entity: { readonly entity?: unknown }) =>
    typeof entity.entity === "string" ? [entity.entity] : [],
  );
}

/**
 * The other exported services whose members this service's members reach.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @param exported - Stored IDs of every exported service of the package.
 * @returns The siblings' names, sorted.
 */
export function siblingsOf(
  graph: LibraryGraph,
  service: string,
  exported: ReadonlySet<string>,
): readonly string[] {
  const owner = new Map(graph.nodes.map((node) => [node.id, serviceOf(node)]));
  const siblings = new Set<string>();
  for (const edge of graph.edges) {
    if (owner.get(edge.from) !== service) continue;
    const target = owner.get(edge.to);
    if (target !== undefined && target !== service && exported.has(target))
      siblings.add(nameOfStoredId(target));
  }
  return [...siblings].sort();
}

/**
 * The variables the service reads, with their kind from the package's `defineEnv`.
 * @param graph - The checked graph.
 * @param names - The names its files read.
 * @param probed - The default and literal values the probe read, by name.
 * @returns One entry per name, sorted; an undeclared name has the kind `unknown`. A secret stays
 *   required even with a default, since its default never leaves the package.
 */
export function variablesOf(
  graph: LibraryGraph,
  names: ReadonlySet<string>,
  probed: Readonly<Record<string, { readonly default?: unknown; readonly values?: unknown }>> = {},
): readonly ExportEnvVariable[] {
  const declared = new Map(
    graph.nodes.filter((node) => node.kind === "env").map((node) => [node.id, node]),
  );
  return [...names].sort().map((name) => {
    const node = declared.get(name);
    const sensitive = node?.["sensitive"] === true;
    const known = probed[name] ?? {};
    return {
      name,
      type: typeof node?.["type"] === "string" ? node["type"] : "unknown",
      sensitive,
      required: node?.["hasDefault"] !== true || sensitive,
      ...(known.default === undefined || sensitive ? {} : { default: known.default }),
      ...(Array.isArray(known.values)
        ? { values: known.values as ExportEnvVariable["values"] & {} }
        : {}),
    };
  });
}
