/**
 * What an exported service needs from the application that imports it (design D4 and D11, Labs),
 * inferred from the compiled graph and descriptors, never declared: one requirement per kind its
 * members use (a cache, storage, a database, realtime, jobs, durable events, email, a model), each
 * with the logical labels its descriptors name in `connection`, and the database drivers that can
 * serve every feature of its entities. `database.drivers` in `export.ts` may narrow that set; a
 * driver it adds is `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED`.
 */
import { nameOfStoredId } from "relkit/contracts";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";

/** A database driver, as `exportService` names it. */
export type ExportDriver = "sqlite" | "postgres" | "mysql" | "mongo";

/** Every driver, in a fixed order. */
const DRIVERS: readonly ExportDriver[] = ["sqlite", "postgres", "mysql", "mongo"];

/** What an imported service needs, by kind. */
export type RequirementKind =
  "cache" | "storage" | "database" | "realtime" | "jobs" | "events" | "email" | "model";

/** One requirement: its kind and the labels its descriptors use, sorted; `default` when unnamed. */
export interface ExportRequirement {
  readonly kind: RequirementKind;
  readonly labels: readonly string[];
}

/** An entity feature that rules drivers out, and the drivers that serve it. */
export interface DriverFeature {
  readonly feature: string;
  readonly entity: string;
  readonly drivers: readonly ExportDriver[];
}

/** What inference reads: graph nodes and evaluated descriptors, as the compiler holds them. */
export interface RequirementSource {
  readonly nodes: readonly Readonly<Record<string, unknown>>[];
  readonly descriptors: readonly {
    readonly kind: string;
    readonly id: string;
    readonly value: unknown;
  }[];
}

/** What one exported service needs. */
export interface ExportRequirements {
  readonly requirements: readonly ExportRequirement[];
  /** The drivers every entity feature allows; all four when the service uses no database. */
  readonly drivers: readonly ExportDriver[];
  readonly features: readonly DriverFeature[];
  /** The database service nodes the service uses. */
  readonly services: readonly Readonly<Record<string, unknown>>[];
}

/** The requirement each descriptor kind brings. */
const KIND_REQUIREMENT: Readonly<Record<string, RequirementKind>> = {
  cache: "cache",
  bucket: "storage",
  channel: "realtime",
  job: "jobs",
  task: "jobs",
  email: "email",
  agent: "model",
};

/** The order requirements are listed in. */
const ORDER: readonly RequirementKind[] = [
  "cache",
  "storage",
  "database",
  "realtime",
  "jobs",
  "events",
  "email",
  "model",
];

/**
 * Infers what an exported service needs.
 * @param source - The compiled graph nodes and descriptors of the package.
 * @param service - The exported service's stored ID. Its members start with it or, in a multi-word
 *   folder, with its camelCase name.
 * @returns Its requirements in a fixed order, and the drivers its entities allow.
 */
export function inferExportRequirements(
  source: RequirementSource,
  service: string,
): ExportRequirements {
  const labels = new Map<RequirementKind, Set<string>>();
  const need = (kind: RequirementKind, label: string) =>
    labels.set(kind, (labels.get(kind) ?? new Set()).add(label));
  const databases = new Set<string>();
  const prefixes = [`${service}.`, `${nameOfStoredId(service)}.`];
  for (const descriptor of source.descriptors) {
    if (!prefixes.some((prefix) => descriptor.id.startsWith(prefix))) continue;
    const value = record(descriptor.value);
    const label = typeof value["connection"] === "string" ? value["connection"] : "default";
    const kind = KIND_REQUIREMENT[descriptor.kind];
    if (kind !== undefined) need(kind, label);
    if (descriptor.kind === "function" && value["event"] !== undefined)
      if ((value["delivery"] ?? "durable") === "durable") need("events", label);
    const listed = record(value["dependencies"])["databases"];
    if (Array.isArray(listed))
      for (const name of listed) if (typeof name === "string") databases.add(name);
  }
  const services = databaseServices(source, service, databases);
  for (const node of services) need("database", stringOr(record(node["capability"])["connection"]));
  const features = services.flatMap(entityFeatures);
  const drivers = DRIVERS.filter((driver) =>
    features.every((feature) => feature.drivers.includes(driver)),
  );
  const requirements = ORDER.flatMap((kind) => {
    const named = labels.get(kind);
    return named === undefined ? [] : [{ kind, labels: [...named].sort() }];
  });
  return { requirements, drivers, features, services };
}

/** The database service nodes the service is, or lists under `databases`. */
function databaseServices(
  source: RequirementSource,
  service: string,
  listed: ReadonlySet<string>,
): readonly Readonly<Record<string, unknown>>[] {
  return source.nodes.filter((node) => {
    const capability = record(node["capability"]);
    if (node["kind"] !== "service" || capability["kind"] !== "database") return false;
    const id = node["id"];
    const isDefault = capability["default"] === true || id === "database";
    const name = nameOfStoredId(String(id));
    return id === service || listed.has(name) || (listed.has("database") && isDefault);
  });
}

/** The features of a database service's entities that rule drivers out. */
function entityFeatures(node: Readonly<Record<string, unknown>>): readonly DriverFeature[] {
  const entities = record(node["capability"])["entities"];
  if (!Array.isArray(entities)) return [];
  return entities.flatMap((value: unknown) => {
    const entity = record(value);
    const name = stringOr(entity["entity"], "an entity");
    const fields = Array.isArray(entity["fields"]) ? entity["fields"] : [];
    const view = record(entity["view"])["kind"];
    const found: DriverFeature[] = [];
    if (fields.some((field: unknown) => record(field)["kind"] === "vector"))
      found.push({ feature: "a vector field", entity: name, drivers: ["postgres", "mongo"] });
    // MongoDB takes only an ObjectId key, which no other driver takes.
    const key = fields.map(record).find((field) => field["primary"] === true);
    const kind = stringOr(key?.["kind"], "");
    if (key !== undefined && view === undefined)
      found.push(
        kind === "objectId"
          ? { feature: "an ObjectId key", entity: name, drivers: ["mongo"] }
          : {
              feature: `${/^[aeiou]/u.test(kind) ? "an" : "a"} ${kind} key`,
              entity: name,
              drivers: ["sqlite", "postgres", "mysql"],
            },
      );
    if (view === "materialized")
      found.push({ feature: "a materialized view", entity: name, drivers: ["postgres"] });
    else if (view !== undefined)
      found.push({ feature: "a view", entity: name, drivers: ["sqlite", "postgres", "mysql"] });
    return found;
  });
}

/**
 * Reports each driver `database.drivers` lists that a feature of the entities rules out.
 * @param inferred - What the service needs.
 * @param declared - The drivers `export.ts` lists, with the file and line of the list.
 * @param projectRoot - Absolute project root, for the portable path.
 * @returns One error per added driver, naming the feature that rules it out.
 */
export function driverWidenedFindings(
  inferred: ExportRequirements,
  declared: {
    readonly service: string;
    readonly drivers: readonly string[];
    readonly file: string;
    readonly line: number;
    readonly column: number;
  },
  projectRoot: string,
): readonly Diagnostic[] {
  return declared.drivers.flatMap((driver) => {
    const feature = inferred.features.find(
      (candidate) => !candidate.drivers.includes(driver as ExportDriver),
    );
    if (feature === undefined) return [];
    return [
      createDiagnostic(
        {
          code: "RELKIT_SERVICE_EXPORT_DRIVER_WIDENED",
          severity: "error",
          message: `database.drivers of ${declared.service} lists ${driver}, which does not support ${feature.feature} of ${feature.entity}.`,
          suggestion: `Remove ${driver} from database.drivers, or remove ${feature.feature} from ${feature.entity}.`,
          file: declared.file,
          line: declared.line,
          column: declared.column,
        },
        { projectRoot },
      ),
    ];
  });
}

/** A value as a record; an empty one for anything else. */
function record(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** A string value, or the fallback. */
function stringOr(value: unknown, fallback = "default"): string {
  return typeof value === "string" ? value : fallback;
}
