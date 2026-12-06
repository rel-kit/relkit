/**
 * Reads a generated `auth.entities.ts` back, its hash and each entity's fields, and compares it with
 * a new rendering: what the stale check reports and what a run prints. Only RelKit writes the
 * file, so its fixed layout is read with patterns rather than a TypeScript parser.
 */
import type { AuthEntitySummary } from "./auth-entities.types.js";
import type { AuthEntityChange } from "./auth.schemas.js";

/** A generated file as read back. */
export interface GeneratedAuthEntities {
  /** The schema hash in its header, absent when the file was edited past recognition. */
  readonly hash: string | undefined;
  /** Each entity. */
  readonly entities: readonly AuthEntitySummary[];
}

/**
 * Reads a generated file.
 * @param source - The file's text.
 * @returns Its hash and entities.
 */
export function readGeneratedAuthEntities(source: string): GeneratedAuthEntities {
  const hash = /^\/\/ relkit-auth-schema: ([0-9a-f]+)$/mu.exec(source)?.[1];
  const entities: AuthEntitySummary[] = [];
  const block =
    /export const (\w+) = defineEntity\(\s*"\w+",\s*\(t\) => \(\{\n([\s\S]*?)\n\s*\}\),\s*\{ table: "([^"]+)"/gu;
  for (const match of source.matchAll(block)) {
    const fields = [...match[2]!.matchAll(/^\s*(\w+):/gmu)]
      .map((field) => field[1]!)
      .filter((field) => field !== "id");
    entities.push({ name: match[1]!, table: match[3]!, fields });
  }
  return { hash, entities };
}

/**
 * The entities added, changed or removed between two versions of the file.
 * @param before - The entities on disk.
 * @param after - The entities of the new rendering.
 * @returns One change per entity that differs, in the new rendering's order, removals last.
 */
export function diffAuthEntities(
  before: readonly AuthEntitySummary[],
  after: readonly AuthEntitySummary[],
): AuthEntityChange[] {
  const old = new Map(before.map((entity) => [entity.name, entity]));
  const changes: AuthEntityChange[] = [];
  for (const entity of after) {
    const previous = old.get(entity.name);
    if (previous === undefined) {
      changes.push({
        name: entity.name,
        table: entity.table,
        change: "added",
        fields: entity.fields,
      });
      continue;
    }
    const added = entity.fields.filter((field) => !previous.fields.includes(field));
    const removed = previous.fields.filter((field) => !entity.fields.includes(field));
    if (added.length + removed.length > 0)
      changes.push({
        name: entity.name,
        table: entity.table,
        change: "changed",
        fields: [...added.map((field) => `+${field}`), ...removed.map((field) => `-${field}`)],
      });
  }
  const names = new Set(after.map((entity) => entity.name));
  for (const entity of before)
    if (!names.has(entity.name))
      changes.push({
        name: entity.name,
        table: entity.table,
        change: "removed",
        fields: entity.fields,
      });
  return changes;
}

/**
 * The message of `RELKIT_AUTH_ENTITIES_STALE`: what the config has that the file lacks, and the fix.
 * @param config - The config file's name.
 * @param file - The generated file's name.
 * @param changes - The differences.
 * @returns The message.
 */
export function staleMessage(config: string, file: string, changes: readonly AuthEntityChange[]) {
  const missing = [
    ...changes.filter((change) => change.change === "added").map((change) => change.name),
    ...changes
      .filter((change) => change.change === "changed")
      .flatMap((change) =>
        change.fields
          .filter((field) => field.startsWith("+"))
          .map((field) => `${change.name}.${field.slice(1)}`),
      ),
  ];
  const extra = [
    ...changes.filter((change) => change.change === "removed").map((change) => change.name),
    ...changes
      .filter((change) => change.change === "changed")
      .flatMap((change) =>
        change.fields
          .filter((field) => field.startsWith("-"))
          .map((field) => `${change.name}.${field.slice(1)}`),
      ),
  ];
  return [
    `${config} and ${file} differ: the file was generated from another Better Auth config.`,
    ...(missing.length === 0 ? [] : [`Missing: ${missing.join(", ")}`]),
    ...(extra.length === 0 ? [] : [`No longer in the config: ${extra.join(", ")}`]),
    ...(missing.length + extra.length === 0 ? ["A field's type or options changed."] : []),
    "Run: relkit auth generate",
  ].join("\n");
}
