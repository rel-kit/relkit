/**
 * Checks on names. `RELKIT_CONVENTION_NAME` (design D21): a word that ends with its kind, such as
 * `orders.orderCreatedEvent`, or a job whose `name` is not its word. `RELKIT_NAME_COLLISION` (design D4): two stored IDs of one kind with one name, such as the
 * caches `orders.rate-limits` and `orders.rateLimits`. Neither gets a `Relkit.Names` entry and both
 * keep working by ID. Its level is `check.nameCollision`.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { descriptorWord, nameOfStoredId } from "relkit/contracts";
import { applicationNames } from "./context-registry-names.js";
import { identityKey } from "./context-registry-identities.js";
import { dependencyMapDiagnostics } from "./dependency-map-deprecation.js";
import { providerMapDiagnostics } from "./provider-map-deprecation.js";
import { keyFormatDiagnostics } from "./key-format-checks.js";
import { MEMBER_MAPS_TEXT } from "./deprecation-texts.js";

export const NAME_COLLISION = "RELKIT_NAME_COLLISION";
export const CONVENTION_NAME = "RELKIT_CONVENTION_NAME";

/** The word each kind must not end with. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  agent: "Agent",
  bucket: "Bucket",
  cache: "Cache",
  channel: "Channel",
  constants: "Constants",
  email: "Email",
  error: "Error",
  event: "Event",
  function: "Function",
  job: "Job",
  middleware: "Middleware",
  notification: "Notification",
  pdf: "Pdf",
  prompt: "Prompt",
  service: "Service",
  task: "Task",
  tool: "Tool",
  transform: "Transform",
};

/**
 * One warning per descriptor that shares its name with another of its kind.
 * @param extracted - Extracted descriptors of the application.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns Warnings located at each colliding descriptor, naming the other's ID and file.
 */
export function nameCollisionDiagnostics(
  extracted: readonly ExtractedDescriptor[],
  identities: ReadonlyMap<string, string>,
): readonly Diagnostic[] {
  return applicationNames(extracted, identities).collisions.flatMap((group) =>
    group.map(({ kind, name, id, entry }) => {
      const others = group
        .filter((other) => other.id !== id)
        .map((other) => `${other.id} (${other.entry.source.file})`)
        .join(", ");
      return createDiagnostic({
        code: NAME_COLLISION,
        severity: "warning",
        message: group.every((other) => other.name === name)
          ? `The ${kind} ${id} and ${others} share the name ${name}, so neither is in Relkit.Names. Both still work by ID.`
          : `The ${kind} ${id} and ${others} clash: one's name is the other's service, so neither is in Relkit.Names. Both still work by ID.`,
        descriptorId: id,
        location: {
          file: entry.source.file,
          line: entry.source.line,
          column: entry.source.column,
        },
        suggestion: `Give one of them another id or file name, so each ${kind} has its own name.`,
      });
    }),
  );
}

/**
 * One warning per descriptor whose word ends with its kind, with the name it would have without it.
 * @param extracted - Extracted descriptors of the application.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns Warnings located at each such descriptor.
 */
export function nameConventionDiagnostics(
  extracted: readonly ExtractedDescriptor[],
  identities: ReadonlyMap<string, string>,
): readonly Diagnostic[] {
  return extracted.flatMap((entry) => {
    const kind = entry.descriptor.kind;
    const suffix = KIND_WORDS[kind];
    const id =
      identities.get(identityKey(entry.reference.module, entry.exportName)) ?? entry.descriptor.id;
    if (suffix === undefined || id.startsWith("unbound.")) return [];
    const name = nameOfStoredId(id);
    const dot = name.lastIndexOf(".");
    const word = name.slice(dot + 1);
    const location = {
      file: entry.source.file,
      line: entry.source.line,
      column: entry.source.column,
    };
    const jobName = kind === "job" ? declaredJobName(entry) : undefined;
    const jobWord = jobName === undefined ? word : jobWordOf(entry, word);
    if (jobName !== undefined && jobName !== jobWord)
      return [
        createDiagnostic({
          code: CONVENTION_NAME,
          severity: "warning",
          message: `The job ${name} has the name "${jobName}", not its word ${jobWord}.`,
          descriptorId: id,
          location,
          suggestion: `Leave name out, or set name: "${jobWord}". Or give the job the id or file name that "${jobName}" is the word of.`,
        }),
      ];
    if (!word.endsWith(suffix) || word.length === suffix.length) return [];
    const suggested = `${name.slice(0, dot + 1)}${word.slice(0, -suffix.length)}`;
    return [
      createDiagnostic({
        code: CONVENTION_NAME,
        severity: "warning",
        message: `The ${kind} ${name} ends with its kind. Its name would be ${suggested}.`,
        descriptorId: id,
        location,
        suggestion: `Name it ${suggested}: the kind is never part of the word.`,
      }),
    ];
  });
}

/** A job's declared `name`, read from its evaluated descriptor; a job without one has none. */
function declaredJobName(entry: ExtractedDescriptor): string | undefined {
  const metadata: unknown = entry.descriptor.metadata;
  if (typeof metadata !== "object" || metadata === null || !("name" in metadata)) return undefined;
  const name = metadata.name;
  return typeof name === "string" && !name.startsWith("unbound.") ? name : undefined;
}

/** A job's word: its file's when its source writes no `id` (its ID is then its name), else the
 * word of its stored ID. */
function jobWordOf(entry: ExtractedDescriptor, word: string): string {
  const options = entry.exportFact?.factory?.options;
  return options !== undefined && !options.includes("id")
    ? descriptorWord({ file: entry.source.file })
    : word;
}

/**
 * One deprecation warning per service that maps its members by key (design D7).
 * @param extracted - Extracted descriptors of the application.
 * @returns Warnings located at each such service; its level is `check.deprecated`.
 */
export function memberMapDiagnostics(
  extracted: readonly ExtractedDescriptor[],
): readonly Diagnostic[] {
  return extracted.flatMap((entry) =>
    entry.descriptor.kind === "service" && (entry.facts?.serviceMembers.length ?? 0) > 0
      ? [
          createDiagnostic({
            ...MEMBER_MAPS_TEXT,
            severity: "warning",
            location: {
              file: entry.source.file,
              line: entry.source.line,
              column: entry.source.column,
            },
          }),
        ]
      : [],
  );
}

/**
 * Every name warning of a check: collisions, the naming convention, member maps, dependency maps,
 * a flat `providers` map and invented keys that are not camelCase.
 * @param extracted - Extracted descriptors of the application.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns The warnings, in that order.
 */
export const nameDiagnostics = (
  extracted: readonly ExtractedDescriptor[],
  identities: ReadonlyMap<string, string>,
): readonly Diagnostic[] => [
  ...nameCollisionDiagnostics(extracted, identities),
  ...nameConventionDiagnostics(extracted, identities),
  ...memberMapDiagnostics(extracted),
  ...dependencyMapDiagnostics(extracted),
  ...providerMapDiagnostics(extracted),
  ...keyFormatDiagnostics(extracted),
];
