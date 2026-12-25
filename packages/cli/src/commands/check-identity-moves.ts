/**
 * `RELKIT_IDENTITY_MOVED` (design D15): a durable descriptor without `id` takes its stored ID from its
 * file, so renaming the file by hand changes that ID silently. Each check compares its durable
 * descriptors with derived IDs against the record the previous check on this machine left in
 * `.relkit/state/identities.json`, warns when one is gone and one of the same kind and definition
 * has appeared under a new ID, and then records its own. A heuristic: a fresh clone has no record.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Effect, Option, Schema } from "effect";
import { canonicalJson } from "relkit/contracts";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { cliPromise } from "../cli-errors.js";
import { identityKey } from "../compiler/context-registry-identities.js";
import type { ExtractedDescriptor } from "../compiler/discovery/extract.js";
import { keyedBy } from "../rename/rename-identity.js";
import type { RenameKind } from "../rename/rename.types.js";

export const IDENTITY_MOVED = "RELKIT_IDENTITY_MOVED";
const RECORD = ".relkit/state/identities.json";

/** Durable graph kinds and the rename kind that names them; an event function is a `trigger`. */
const DURABLE: Readonly<Record<string, RenameKind>> = {
  task: "task",
  job: "job",
  event: "event",
  trigger: "event-function",
  cache: "cache",
  bucket: "bucket",
  channel: "channel",
  error: "error",
  notification: "notification",
};

/** One durable descriptor; its definition omits its identity, so a renamed file matches itself. */
const IdentityRecord = Schema.Struct({
  kind: Schema.String,
  id: Schema.String,
  definition: Schema.String,
});
type IdentityRecord = Schema.Schema.Type<typeof IdentityRecord>;

/** The record file; one that does not decode counts as no earlier check. */
const decodeRecord = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ entries: Schema.Array(IdentityRecord) })),
);

/**
 * Compares this check's derived durable IDs with the previous check's and records this check's.
 * @param projectRoot - Project root.
 * @param extracted - Extracted descriptors.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns One warning per descriptor whose derived ID moved since the previous check.
 */
export const identityMoveDiagnosticsEffect = Effect.fn("Project.identityMoves")(function* (
  projectRoot: string,
  extracted: readonly ExtractedDescriptor[],
  identities: ReadonlyMap<string, string>,
) {
  const path = join(projectRoot, RECORD);
  const current = extracted.flatMap((entry) => {
    const kind = entry.descriptor.kind;
    const id = identities.get(identityKey(entry.reference.module, entry.exportName));
    // A declared `id` is the evaluated one; a derived ID exists only after normalization.
    if (
      !Object.hasOwn(DURABLE, kind) ||
      id === undefined ||
      !entry.descriptor.id.startsWith("unbound.")
    )
      return [];
    return [{ entry, record: { kind, id, definition: definitionOf(entry) } }];
  });
  const previous = yield* cliPromise("project.identities.read", () =>
    readFile(path, "utf8").then(
      (text): readonly IdentityRecord[] =>
        Option.match(decodeRecord(text), { onNone: () => [], onSome: ({ entries }) => entries }),
      (): readonly IdentityRecord[] => [],
    ),
  );
  yield* cliPromise("project.identities.write", async () => {
    await mkdir(dirname(path), { recursive: true });
    // Written beside the record and moved over it, so an interrupted check leaves the old one.
    const temporary = `${path}.${process.pid}.tmp`;
    await writeFile(
      temporary,
      `${canonicalJson({ version: 1, entries: current.map(({ record }) => record) })}\n`,
    );
    await rename(temporary, path);
  });
  const now = new Set(current.map(({ record }) => `${record.kind}\0${record.id}`));
  const before = new Set(previous.map((record) => `${record.kind}\0${record.id}`));
  return previous.flatMap((old): Diagnostic[] => {
    if (now.has(`${old.kind}\0${old.id}`)) return [];
    const moved = current.filter(
      ({ record }) =>
        record.kind === old.kind &&
        record.definition === old.definition &&
        !before.has(`${record.kind}\0${record.id}`),
    );
    if (moved.length !== 1) return [];
    const { entry, record } = moved[0]!;
    const kind = DURABLE[old.kind]!;
    const segment = old.id.split(".").at(-1) ?? old.id;
    return [
      createDiagnostic({
        code: IDENTITY_MOVED,
        severity: "warning",
        message: `The ${kind} ${record.id} was ${old.id} at the last check, because its file has a new name. ${keyedBy(kind)}, so what is stored under ${old.id} is no longer reached.`,
        descriptorId: record.id,
        location: { file: entry.source.file, line: entry.source.line, column: entry.source.column },
        suggestion: `To keep ${old.id}, add id: "${segment}" to its options. To keep ${record.id}, move what is stored under the old ID. Next time, relkit rename ${kind} asks before it changes a stored ID.`,
      }),
    ];
  });
});

/** The descriptor's metadata without the fields that carry its identity. */
function definitionOf(entry: ExtractedDescriptor): string {
  const metadata = entry.descriptor.metadata;
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata))
    return canonicalJson(metadata);
  const { id: _id, name: _name, ref: _ref, ...rest } = metadata as Record<string, unknown>;
  return canonicalJson(rest);
}
