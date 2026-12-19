/**
 * What the service page shows of an imported service and of a service's own middleware (design
 * D26, Labs). The graph's service node of an import carries `imported`: its package, version,
 * export, the entry bound to each requirement, its variables by name, its hooks and its props. A
 * service's own middleware is a middleware node without a path; a middleware file mounts it with a
 * node whose `target` names it.
 */
import type { GraphNode, GraphSnapshot } from "./graph-model";

/**
 * An import as the service page shows it.
 * @experimental
 */
export interface ImportedServiceView {
  /** `relkit-moyasar@1.2.0`. */
  readonly source: string;
  /** The export's name in the package. */
  readonly export: string;
  /** `cache → requests`, one per requirement and label. */
  readonly bindings: readonly string[];
  /** Variable names; the graph holds no value. */
  readonly variables: readonly string[];
  /** Each hook, and whether the application writes it or the default runs. */
  readonly hooks: readonly { readonly word: string; readonly by: "app" | "default" }[];
  /** The props. */
  readonly props: Readonly<Record<string, unknown>>;
}

/**
 * A middleware a service owns, with the paths that mount it.
 * @experimental
 */
export interface OwnedMiddlewareView {
  /** Its name, such as `payments.verifySignature`. */
  readonly id: string;
  /** The paths middleware files mount it at; empty when nothing mounts it. */
  readonly mounts: readonly string[];
}

/**
 * The import facts of a service node.
 * @param node - A service node.
 * @returns The view; undefined for a service the application wrote.
 * @experimental
 */
export function importedService(node: GraphNode | undefined): ImportedServiceView | undefined {
  const facts = record(node?.meta?.imported);
  if (facts === undefined) return undefined;
  return {
    source: `${text(facts.package)}@${text(facts.version)}`,
    export: text(facts.export),
    bindings: records(facts.bindings).map((binding) => {
      const kind = text(binding.kind);
      const label = text(binding.label);
      const name =
        label === "" || label === "default" || label === kind ? kind : `${kind} ${label}`;
      return `${name} → ${text(binding.entry)}`;
    }),
    variables: Array.isArray(facts.variables) ? facts.variables.map(text) : [],
    hooks: records(facts.hooks).map((hook) => ({
      word: text(hook.word),
      by: hook.implemented === true ? "app" : "default",
    })),
    props: record(facts.props) ?? {},
  };
}

/**
 * The middleware a service owns, each with the paths that mount it.
 * @param graph - The active graph.
 * @param service - The service's ID.
 * @returns Each owned middleware, by name.
 * @experimental
 */
export function ownedMiddleware(
  graph: GraphSnapshot,
  service: string,
): readonly OwnedMiddlewareView[] {
  const middleware = graph.nodes.filter((node) => node.kind === "middleware");
  return middleware
    .filter(
      (node) =>
        text(node.meta?.path) === "" &&
        node.meta?.target === undefined &&
        (node.domainId === service || node.id.startsWith(`${service}.`)),
    )
    .map((node) => ({
      id: node.id,
      mounts: middleware
        .filter((mount) => mount.meta?.target === node.id)
        .map((mount) => text(mount.meta?.path) || "*")
        .sort(),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

/**
 * The import that owns an entity, for an entity an import brought.
 * @param entity - An entity of a database service's capability.
 * @returns The import's service and package; undefined for the application's own entity.
 * @experimental
 */
export function entityOwner(
  entity: Readonly<Record<string, unknown>>,
): { readonly service: string; readonly package: string } | undefined {
  const imported = record(entity.imported);
  if (imported === undefined) return undefined;
  return { service: text(imported.service), package: text(imported.package) };
}

function record(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
}

function records(value: unknown): readonly Readonly<Record<string, unknown>>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    const entry = record(item);
    return entry === undefined ? [] : [entry];
  });
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
