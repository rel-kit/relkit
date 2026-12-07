/**
 * The database calls of a trace, for its Database tab: each `relkit.database.*` span with its
 * operation, entity, label, outcome, duration, change counts and recorded statement texts. Only
 * these named attributes are read, so a client, a credential or a parameter value that reached a
 * span is never shown: statements carry text only, and `db.query.parameters` is not read.
 */
import type { InspectorObject } from "./api-types";

/** One statement of a call. */
export interface DatabaseStatement {
  readonly text: string;
  readonly durationMs?: number;
  readonly failed: boolean;
}

/** One database call. */
export interface DatabaseCall {
  readonly spanId: string;
  readonly operation: string;
  readonly database?: string;
  readonly entity?: string;
  readonly label?: string;
  readonly outcome: string;
  readonly durationMs?: number;
  /** `creates`, `updates`, `deletes` and `rows`, when the call recorded them. */
  readonly counts: Readonly<Record<string, number>>;
  readonly statements: readonly DatabaseStatement[];
}

const COUNTS = ["creates", "updates", "deletes", "rows"] as const;

const record = (value: unknown): Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/**
 * The database calls of a trace's spans, in span order, each span once.
 * @param spans - The trace's span records.
 * @returns The calls.
 */
export function databaseCalls(spans: readonly InspectorObject[]): readonly DatabaseCall[] {
  const seen = new Set<string>();
  const calls: DatabaseCall[] = [];
  for (const span of spans) {
    const name = text(span.name) ?? "";
    if (!name.startsWith("relkit.database.")) continue;
    const spanId = text(span.spanId) ?? `${name}:${calls.length}`;
    if (seen.has(spanId)) continue;
    seen.add(spanId);
    const attributes = record(span.attributes);
    const counts: Record<string, number> = {};
    for (const key of COUNTS) {
      const value = number(attributes[`relkit.database.${key}`]);
      if (value !== undefined) counts[key] = value;
    }
    const statements = (Array.isArray(span.events) ? span.events : []).flatMap((event) => {
      const value = record(event);
      if (value.name !== "db.statement") return [];
      const fields = record(value.attributes);
      const statement = text(fields["db.query.text"]);
      if (statement === undefined) return [];
      const durationMs = number(fields["relkit.database.duration_ms"]);
      return [
        {
          text: statement,
          ...(durationMs === undefined ? {} : { durationMs }),
          failed: fields["relkit.database.failed"] === true,
        },
      ];
    });
    const optional = (key: string, value: string | undefined) =>
      value === undefined ? {} : { [key]: value };
    const durationMs = number(span.durationMs);
    calls.push({
      spanId,
      operation: text(attributes["db.operation.name"]) ?? name.slice("relkit.database.".length),
      ...optional("database", text(attributes["relkit.database.profile"])),
      ...optional("entity", text(attributes["relkit.database.entity"])),
      ...optional("label", text(attributes["relkit.database.label"])),
      outcome:
        text(attributes["relkit.database.outcome"]) ??
        text(span.outcome) ??
        text(attributes["relkit.outcome"]) ??
        "ok",
      ...(durationMs === undefined ? {} : { durationMs }),
      counts,
      statements,
    });
  }
  return calls;
}
