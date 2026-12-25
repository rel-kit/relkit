/**
 * Derives scaffold source destinations from an already selected public boundary
 * while preserving logical artifact IDs and bindings. Pure compatibility helpers
 * report usage/collision exceptions; owning generator workflows translate them.
 */

import { dirname } from "node:path";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";

import { normalizeArtifactName, type NormalizedArtifactName } from "./add-name.js";

import { PlanBuilder } from "./plan-builder.js";
import { RESERVED_WORDS } from "../rename/reserved-words.js";

import type { DiscoveredArtifact } from "./project-discovery-types.js";

/**
 * Derives a normalized source path, descriptor ID and binding for one domain artifact.
 * @param target - Discovered domain or artifact target.
 * @param value - Friendly artifact name.
 * @param directory - Artifact subdirectory beneath the owning domain.
 * @param fileSuffix - Suffix between the file stem and .ts extension.
 * @param kindSuffix - The kind, dropped from the end of the name when the user wrote it there.
 * @param idRule - When the scaffold writes `id`: never, in a map service, always, or always as the
 *   full stored ID; read from the file suffix by default.
 * @returns The artifact's normalized name, path, stored ID, binding and named export.
 */
export function domainArtifact(
  target: DomainTarget,
  value: string,
  directory: string,
  fileSuffix: string,
  kindSuffix?: string,
  idRule: "derived" | "map" | "always" | "dotted" = DURABLE.has(fileSuffix) ? "map" : "derived",
): DomainArtifact {
  const name = wordOf(normalizeArtifactName(value), kindSuffix);
  if (RESERVED_WORDS.has(name.identifier))
    usage(
      `${value} gives the word ${name.identifier}, which TypeScript reserves, so it cannot name an export. Add a word to the name, as in "${value} Orders".`,
    );
  const id = target.nameForm
    ? `${target.domain.identifier}.${name.identifier}`
    : `${target.domain.idSegment}.${name.idSegment}`;
  return {
    name,
    path: `${dirname(target.servicePath)}/${directory}/${name.fileStem}.${fileSuffix}.ts`,
    id,
    writeId: writtenId(idRule, target.nameForm, id, name.identifier),
    binding: name.identifier,
    exportKind: "named",
  };
}

/**
 * The `id` a scaffold writes. The name form derives the stored ID from the file; a map service
 * needs an `id` only where its kind has no other source for one (design D1). An event function
 * reads its own at runtime, and a job keeps its full stored ID.
 */
function writtenId(
  rule: "derived" | "map" | "always" | "dotted",
  nameForm: boolean,
  id: string,
  word: string,
): string | undefined {
  if (rule === "dotted") return id;
  if (nameForm) return rule === "always" ? word : undefined;
  return rule === "derived" ? undefined : id;
}

/** Kinds whose `id` a map service cannot derive: there only a function is keyed by its member. */
const DURABLE = new Set([
  ...["event", "task", "job", "cache", "bucket", "channel", "email", "pdf", "notification"],
  // An error's ID is its public code; constants and prompts derive no service prefix.
  ...["error", "constants", "prompt"],
]);

/**
 * Drops a trailing kind from a name: the kind is never part of the word (design D21).
 * @param name - The normalized name the user gave.
 * @param kind - The kind, such as `event`; nothing is dropped when absent.
 * @returns The name without the kind, or the name itself when it is only the kind.
 */
export function wordOf(
  name: NormalizedArtifactName,
  kind: string | undefined,
): NormalizedArtifactName {
  const suffix = kind === undefined ? undefined : `-${normalizeArtifactName(kind).fileStem}`;
  return suffix !== undefined && name.fileStem.endsWith(suffix) && name.fileStem !== suffix.slice(1)
    ? normalizeArtifactName(name.fileStem.slice(0, -suffix.length))
    : name;
}

/**
 * The `id` property a scaffold writes, if any.
 * @param artifact - The artifact being written.
 * @returns A leading newline and the property, or nothing when the ID is derived.
 */
export function idLine(artifact: DomainArtifact): string {
  return artifact.writeId === undefined ? "" : `\n  id: "${artifact.writeId}",`;
}

export function resolveArtifact(
  builder: PlanBuilder,
  target: DomainTarget,
  kind: DiscoveredArtifact["kind"],
  value: string,
): DiscoveredArtifact {
  // An ID-less descriptor has no static ID, so `<service>.<word>` is matched by its word.
  const prefix = [target.domain.fileStem, target.domain.identifier]
    .map((service) => `${service}.`)
    .find((service) => value.startsWith(service));
  const word = prefix === undefined ? value : value.slice(prefix.length);
  const normalized = normalizeArtifactName(word);
  const candidates = builder.artifacts.filter(
    (artifact) => artifact.domain === target.domain.fileStem && artifact.kind === kind,
  );
  const exact = candidates.find(
    (artifact) =>
      [artifact.binding, fileStem(artifact.path)].includes(word) || artifact.id === value,
  );
  const normalizedMatch = candidates.find(
    (artifact) =>
      normalizeArtifactName(artifact.binding).fileStem === normalized.fileStem ||
      normalizeArtifactName(fileStem(artifact.path)).fileStem === normalized.fileStem,
  );
  const result = exact ?? normalizedMatch;
  if (result === undefined) usage(`Unknown ${kind} in ${target.domain.fileStem}: ${value}`);
  return result;
}

/**
 * Rejects a descriptor ID already present in discovered or planned artifacts.
 * @param builder - Per-request planning owner.
 * @param artifact - The artifact about to be written; its file suffix names its kind.
 * @returns Completion when no artifact owns the ID; otherwise a collision is thrown.
 */
export function assertAvailableId(builder: PlanBuilder, artifact: DomainArtifact): void {
  // The graph keys tasks and jobs apart and every other node by its bare ID, so in a service one
  // word names one task, one job and one other descriptor. An ID-less descriptor has no static ID
  // and is matched by its service folder and word.
  const group = (path: string) => {
    const kind = /\.([a-z]+)\.tsx?$/.exec(path)?.[1];
    return kind === "task" || kind === "job" ? kind : "node";
  };
  const service = (path: string) => dirname(dirname(path));
  const taken = builder.artifacts.find(
    (other) =>
      group(other.path) === group(artifact.path) &&
      (other.id === artifact.id ||
        (other.id === undefined &&
          other.binding === artifact.binding &&
          service(other.path) === service(artifact.path))),
  );
  if (taken !== undefined)
    collision(
      `${taken.path} already uses ${artifact.id}. A word names one descriptor in a service, apart from a task and a job: choose another word.`,
    );
}

/**
 * Converts a source path into its @app import alias.
 * @param path - Project-relative src path ending in .ts.
 * @returns An @app module specifier with a .js extension.
 */
export function sourceModule(path: string): string {
  return `@app/${path.replace(/^src\//, "").replace(/\.ts$/, ".js")}`;
}

/**
 * Renders a default or named import declaration.
 * @param binding - Imported binding name.
 * @param module - Module specifier.
 * @param exportKind - Named export selection; otherwise a default import.
 * @param local - Local name, when the binding is taken in the importing file.
 * @returns A complete import statement for the selected export form.
 */
export function sourceImport(
  binding: string,
  module: string,
  exportKind: "default" | "named" | undefined,
  local = binding,
): string {
  if (exportKind !== "named") return `import ${local} from "${module}";`;
  return local === binding
    ? `import { ${binding} } from "${module}";`
    : `import { ${binding} as ${local} } from "${module}";`;
}

/**
 * Renders a domain's initial generic service declaration.
 * @param domain - Normalized domain identity.
 * @returns Source importing defineService and declaring the normalized service ID.
 */
export function serviceSource(domain: NormalizedArtifactName): string {
  return `import { defineService } from "relkit/services";\n\nexport const ${domain.identifier} = defineService({});\n`;
}

/**
 * Rejects unsupported or incomplete scaffold arguments.
 * @param message - Diagnostic explaining the unsupported arguments.
 * @returns No value; throws AddScaffoldError with RELKIT_ADD_USAGE.
 */
export function usage(message: string): never {
  throw new AddScaffoldError(ADD_FAILURE_CODES.usage, message);
}

/**
 * Rejects an existing declaration that conflicts with planned output.
 * @param message - Diagnostic explaining the conflicting declaration.
 * @returns No value; throws AddScaffoldError with RELKIT_ADD_COLLISION.
 */
export function collision(message: string): never {
  throw new AddScaffoldError(ADD_FAILURE_CODES.collision, message);
}

/**
 * Uppercases the initial character of a nonempty identifier.
 * @param value - Nonempty identifier produced by name normalization.
 * @returns The identifier with its first character capitalized.
 */
export function capitalize(value: string): string {
  if (value.length === 0) throw new TypeError("A normalized identifier must not be empty.");
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

/**
 * Reads the file stem before the first extension separator.
 * @param path - Path inside the current project or owned resource.
 * @returns The final path component up to its first dot.
 */
export function fileStem(path: string): string {
  return path.split("/").at(-1)?.split(".")[0] ?? "";
}

import type { DomainTarget, DomainArtifact } from "./domain-planning.types.js";
