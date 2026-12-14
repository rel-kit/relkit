/**
 * The pure half of the same-ID check (design D18): builds a snapshot from decoded generated files
 * and compares two snapshots. `scripts/same-ids.ts` reads the files and runs the command line.
 */
import type { Schema } from "effect";
import type { ClientContract, Graph, GraphEdge, GraphNode, OpenApi } from "./same-ids.schemas.js";
import { SameIdSnapshot } from "./same-ids.schemas.js";

/** The kinds of D1's first row, whose stored ID may change in spelling only. */
const FIRST_ROW = new Set(["function", "constants", "prompt", "email", "pdf"]);
/** Graph nodes that are not descriptors with a stored ID. */
const NOT_DESCRIPTORS = new Set(["app", "env", "provider", "trigger"]);

const byJson = <T>(items: readonly T[]): readonly T[] =>
  [...items].sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));

/**
 * Spells every segment of an ID in camelCase, as names and client paths do.
 * @param id - A stored ID such as `orders.create-order`.
 * @returns The camelCase spelling, `orders.createOrder`.
 */
export const camelId = (id: string): string =>
  id.replace(/[-_]+([a-zA-Z0-9])/gu, (_, letter: string) => letter.toUpperCase());

// An event-only function is an event function, a second-row kind; an agent's generated invoke
// function (`relkit.agent.<agent>.invoke`) carries the agent's ID and is second-row too.
const kindOf = (node: GraphNode): string => {
  if (node.kind !== "function") return node.kind;
  if (node.invocationMode === "event-only") return "event function";
  return node.id.startsWith("relkit.agent.") ? "agent function" : "function";
};
const storedId = (node: GraphNode): string => node.jobId ?? node.id;

/**
 * The stored ID of each descriptor and the entry each feature resolves to.
 * @param descriptors - Graph nodes that are descriptors.
 * @returns The `ids` and `features` sections.
 */
const descriptorSections = (descriptors: readonly GraphNode[]) => ({
  ids: byJson(descriptors.map((node) => ({ kind: kindOf(node), id: storedId(node) }))),
  features: byJson([
    ...descriptors
      .filter((node) => node.profile !== undefined)
      .map((node) => ({ kind: kindOf(node), id: node.id, entry: node.profile ?? "" })),
    ...descriptors
      .filter((node) => node.stateProfile !== undefined)
      .map((node) => ({
        kind: `${kindOf(node)} state`,
        id: node.id,
        entry: node.stateProfile ?? "",
      })),
  ]),
});

const text = (value: Schema.Json | undefined): string => (typeof value === "string" ? value : "");
const eventKeys = (events: Schema.Json | undefined): readonly string[] =>
  typeof events === "object" && events !== null && !globalThis.Array.isArray(events)
    ? Object.keys(events)
    : [];

/**
 * What durable work is keyed by: jobs, provider entries, channel event keys and schedules.
 * @param nodes - Every graph node.
 * @returns The `jobs`, `entries`, `channelEvents` and `schedules` sections.
 */
const durableSections = (nodes: readonly GraphNode[]) => ({
  jobs: byJson(
    nodes
      .filter((node) => node.kind === "job")
      .map((node) => ({ id: storedId(node), name: node.name ?? "" })),
  ),
  entries: nodes
    .filter((node) => node.kind === "provider")
    .map((node) => `${text(node.capability)} ${node.profile ?? ""}`)
    .sort(),
  channelEvents: byJson(
    nodes
      .filter((node) => node.kind === "channel")
      .flatMap((node) => eventKeys(node.events).map((event) => ({ channel: node.id, event }))),
  ),
  schedules: byJson(
    nodes.flatMap((node) =>
      (node.schedules ?? []).map((schedule) => ({
        job: storedId(node),
        schedule: schedule.id ?? "",
      })),
    ),
  ),
});

/**
 * The entry every feature resolves to: each `uses-provider-profile` edge, with the capability and
 * the entry key of the provider node it points at.
 * @param nodes - Every graph node.
 * @param edges - Every graph edge.
 * @returns The `resolved` section.
 */
const resolvedSection = (nodes: readonly GraphNode[], edges: readonly GraphEdge[]) => {
  const providers = new Map(
    nodes.filter((node) => node.kind === "provider").map((node) => [node.id, node]),
  );
  return byJson(
    edges.flatMap((edge) => {
      const provider = edge.kind === "uses-provider-profile" ? providers.get(edge.to) : undefined;
      if (provider === undefined) return [];
      return [
        {
          feature: edge.from,
          capability: text(provider.capability),
          entry: provider.profile ?? "",
        },
      ];
    }),
  );
};

const operationId = (operation: Schema.Json): string =>
  typeof operation === "object" &&
  operation !== null &&
  "operationId" in operation &&
  typeof operation.operationId === "string"
    ? operation.operationId
    : "";

/**
 * What clients are keyed by: route IDs and targets, OpenAPI operations and client names.
 * @param openapi - The decoded OpenAPI document.
 * @param contract - The decoded client contract.
 * @returns The `routes`, `openapi` and `clientNames` sections.
 */
const contractSections = (openapi: typeof OpenApi.Type, contract: typeof ClientContract.Type) => ({
  routes: byJson(
    contract.routes.map((route) => ({
      route: route.routeId,
      selector: route.selector,
      target: route.functionId ?? "",
    })),
  ),
  openapi: Object.entries(openapi.paths)
    .flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, operation]) => `${method.toUpperCase()} ${path} ${operationId(operation)}`,
      ),
    )
    .sort(),
  clientNames: byJson(Object.entries(contract.nameToId ?? {}).map(([name, id]) => ({ name, id }))),
});

/**
 * Builds a snapshot from the three generated files.
 * @param generated - The decoded graph, OpenAPI document and client contract.
 * @returns The sorted snapshot.
 */
export function buildSnapshot(generated: {
  readonly graph: typeof Graph.Type;
  readonly openapi: typeof OpenApi.Type;
  readonly contract: typeof ClientContract.Type;
}): SameIdSnapshot {
  const descriptors = generated.graph.nodes.filter((node) => !NOT_DESCRIPTORS.has(node.kind));
  const contract = contractSections(generated.openapi, generated.contract);

  return {
    ...descriptorSections(descriptors),
    ...contract,
    ...durableSections(generated.graph.nodes),
    resolved: resolvedSection(generated.graph.nodes, generated.graph.edges),
  };
}

/**
 * The snapshot as it must read after migration: a first-row ID that `after` holds in its camelCase
 * spelling has moved there, wherever it appears; every other ID is expected unchanged. Only the
 * direction stored ID to camelCase is accepted.
 * @param before - The snapshot before migration.
 * @param after - The snapshot after it, read only for which first-row IDs moved.
 * @returns The snapshot `after` must equal.
 */
function expectedAfterMigration(before: SameIdSnapshot, after: SameIdSnapshot): SameIdSnapshot {
  const isFirstRow = (entry: { readonly kind: string }) => FIRST_ROW.has(entry.kind);
  const present = new Set(after.ids.filter(isFirstRow).map((entry) => entry.id));
  const moved = new Set(
    before.ids
      .filter(isFirstRow)
      .map((entry) => entry.id)
      .filter((id) => camelId(id) !== id && present.has(camelId(id))),
  );
  const spell = (id: string): string => (moved.has(id) ? camelId(id) : id);

  return {
    ...before,
    ids: byJson(before.ids.map((entry) => ({ ...entry, id: spell(entry.id) }))),
    routes: byJson(before.routes.map((route) => ({ ...route, target: spell(route.target) }))),
    clientNames: byJson(before.clientNames.map((entry) => ({ ...entry, id: spell(entry.id) }))),
    features: byJson(before.features.map((feature) => ({ ...feature, id: spell(feature.id) }))),
    resolved: byJson(before.resolved.map((entry) => ({ ...entry, feature: spell(entry.feature) }))),
  };
}

/**
 * Lists every difference between two snapshots, by section.
 * @param snapshots - `before` and `after` the change, and `migrated`: whether first-row IDs may
 *   have become their camelCase spelling.
 * @returns One line per record that is only on one side; empty when they agree.
 */
export function compareSnapshots(snapshots: {
  readonly before: SameIdSnapshot;
  readonly after: SameIdSnapshot;
  readonly migrated: boolean;
}): readonly string[] {
  const expected = snapshots.migrated
    ? expectedAfterMigration(snapshots.before, snapshots.after)
    : snapshots.before;
  // The decoder's own fields are exactly the snapshot's keys, so the cast cannot name a missing one.
  const sections = Object.keys(SameIdSnapshot.fields) as (keyof SameIdSnapshot)[];

  return sections.flatMap((section) => {
    const was = new Set(expected[section].map((item) => JSON.stringify(item)));
    const now = new Set(snapshots.after[section].map((item) => JSON.stringify(item)));
    return [
      ...[...was].filter((item) => !now.has(item)).map((item) => `${section}: missing ${item}`),
      ...[...now].filter((item) => !was.has(item)).map((item) => `${section}: unexpected ${item}`),
    ];
  });
}
