/**
 * `RELKIT_ID_FORMAT` for the keys an application invents (design D25): an entry key of `database`,
 * `cache`, `storage` or `providers`, a key of a channel's `events`, and a schedule's `id`, each with
 * `-`, `_` or `.`. Read from the evaluated descriptors; each keeps working as written, and the
 * warning says what is keyed by it. Its level is `check.idFormat`. `relkit migrate` never rewrites
 * an entry key or a schedule ID; it renames an event key only with `--accept-identity-change`.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { camelCaseSegment } from "relkit/contracts";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { ID_FORMAT } from "./normalize-id-format.js";

type Entries = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

/** What is stored under an entry's key, by the `defineApp` key that holds it. */
const STORED: Readonly<Record<string, string>> = {
  database: "its jobs and events are stored under it",
  cache: "its entries are stored under it",
  storage: "objects are stored under it",
  providers: "its stored name and variables use it",
};

const invented = (key: string) => /[-_.]/.test(key);

/**
 * Reports every invented key of the application that is not camelCase.
 * @param extracted - Extracted descriptors of the application.
 * @returns One warning per key, at the descriptor that declares it.
 */
export function keyFormatDiagnostics(
  extracted: readonly ExtractedDescriptor[],
): readonly Diagnostic[] {
  return extracted.flatMap((entry) => {
    const metadata = (entry.descriptor.metadata ?? {}) as Readonly<Record<string, unknown>>;
    // Only these kinds hold keys the application invents; every other kind has none to report.
    return KEY_READERS.get(entry.descriptor.kind)?.(entry, metadata) ?? [];
  });
}

/** Reads the invented keys of one descriptor kind from its metadata. */
type KeyReader = (
  entry: ExtractedDescriptor,
  metadata: Readonly<Record<string, unknown>>,
) => Diagnostic[];

const KEY_READERS: ReadonlyMap<string, KeyReader> = new Map<string, KeyReader>([
  ["app", (entry, metadata) => entryKeys(entry, metadata.entries as Entries | undefined)],
  ["channel", (entry, metadata) => eventKeys(entry, metadata.events)],
  ["job", (entry, metadata) => scheduleIds(entry, metadata.schedules)],
  [
    "task",
    (entry, metadata) =>
      scheduleIds(entry, (metadata.job as { schedules?: unknown } | undefined)?.schedules),
  ],
]);

function entryKeys(entry: ExtractedDescriptor, entries: Entries | undefined): Diagnostic[] {
  return Object.entries(entries ?? {}).flatMap(([group, map]) =>
    Object.keys(map)
      .filter(invented)
      .map((key) =>
        warning(
          entry,
          `The entry key "${key}" of ${group} is not camelCase. It keeps working: ${STORED[group.split(".")[0]!] ?? "it is stored under it"}, so relkit migrate keeps it.`,
          `Keep the key. A camelCase key, such as "${camelCaseSegment(key)}", would be a new entry.`,
        ),
      ),
  );
}

function eventKeys(entry: ExtractedDescriptor, events: unknown): Diagnostic[] {
  if (events === null || typeof events !== "object") return [];
  return Object.keys(events)
    .filter(invented)
    .map((key) =>
      warning(
        entry,
        `The event key "${key}" of channel ${entry.descriptor.id} is not camelCase; the camelCase key is ${camelCaseSegment(key)}. It keeps working: listeners and replay are keyed by it.`,
        `Keep the key, or run relkit migrate --accept-identity-change to rename it to ${camelCaseSegment(key)} in the channel and every trigger and client call.`,
      ),
    );
}

function scheduleIds(entry: ExtractedDescriptor, schedules: unknown): Diagnostic[] {
  if (!Array.isArray(schedules)) return [];
  return schedules
    .map((schedule) => (schedule as { readonly id?: unknown } | null)?.id)
    .filter((id): id is string => typeof id === "string" && invented(id))
    .map((id) =>
      warning(
        entry,
        `The schedule ID "${id}" is not camelCase. It keeps working: the schedule is keyed by that ID, so relkit migrate keeps it.`,
        `Keep the ID. A camelCase ID, such as "${camelCaseSegment(id)}", would be a new schedule.`,
      ),
    );
}

function warning(entry: ExtractedDescriptor, message: string, suggestion: string): Diagnostic {
  return createDiagnostic({
    code: ID_FORMAT,
    severity: "warning",
    message,
    location: { file: entry.source.file, line: entry.source.line, column: entry.source.column },
    suggestion,
  });
}
