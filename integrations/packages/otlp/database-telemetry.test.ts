/**
 * `relkit/database` telemetry through the OTLP exporter: a real SQLite service runs under a span
 * runtime, its span records go through admission and `otlpPayload`, and its slow-query and
 * repeated-statement records go out as OTLP logs. Database spans carry the entry key, the entity and
 * the target with their `db.*` names. A synthetic secret passed as a query parameter, and as the
 * value a driver error quotes, appears in no span record, log record, diagnostic or exporter
 * payload in either redaction mode, with statements on or off.
 */
import { expect, test } from "bun:test";
import { createSpanId, createTraceId } from "relkit/contracts";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";
import { runInExecutionContext, SpanRuntime, spanSnapshot, startRootSpan } from "relkit/invocation";
import {
  admitObservabilityRecord,
  type ObservabilityRecord,
  type RedactedObservabilityRecord,
} from "relkit/observability";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";
import { otlpPayload } from "./src/runtime/exporter-support.ts";

const Secret = defineEntity("Secret", (t) => ({ id: t.id(), token: t.string().unique() }));
const database = defineDatabase({ entities: { secrets: Secret }, default: true });
const SECRET = "synthetic-secret-3f9c1e";

/**
 * Runs a session that passes the secret as a parameter in every way a handler can.
 * @param mode - The redaction mode.
 * @param statements - Whether statements are recorded.
 * @returns Everything recorded: span and log records, the driver error and the OTLP payloads.
 */
async function run(mode: "off" | "development-redacted", statements: "text" | "off") {
  const policy = { mode, maxBytes: 4_096, redactKeys: [] };
  const records: ObservabilityRecord[] = [];
  const active = await activateDatabaseService(database, {
    connection: { entry: "billing", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => sqliteDialect(path),
    telemetry: {
      settings: { statements, slowQueryMs: 0 },
      parameters: mode === "development-redacted",
      log: (record) =>
        records.push({
          version: 2,
          signal: "log",
          timestamp: new Date().toISOString(),
          level: record.level,
          component: "runtime.database",
          message: record.message,
          fields: record.fields,
        }),
    },
  });
  await active.createSchema();
  const runtime = new SpanRuntime({
    ids: { next: (kind) => (kind === "trace" ? createTraceId() : createSpanId()) },
    observer: (event) => records.push(spanSnapshot(event) as ObservabilityRecord),
    capture: (value) =>
      mode === "off" || value === undefined
        ? undefined
        : { bytes: 1, truncated: false, content: JSON.parse(JSON.stringify(value)) },
  });
  const root = startRootSpan(runtime, "request", "server");
  let duplicate: unknown;
  await runInExecutionContext(
    { span: root, runtime, invocationId: "inv-1", functionId: "billing.charge" },
    async () => {
      const db = active.context;
      await db.secrets.insert({ data: { token: SECRET } });
      duplicate = await db.secrets.insert({ data: { token: SECRET } }).catch((error) => error);
      await db.secrets.findOne({ where: { token: SECRET } });
      await db.secrets.update({ where: { token: SECRET }, data: { token: SECRET } });
      await db.secrets.upsert({ where: { token: SECRET }, create: { token: SECRET }, update: {} });
      await db.query(sql`select id from secrets where token = ${SECRET}`);
      for (let index = 0; index < 12; index += 1)
        await db.secrets.count({ where: { token: SECRET } });
      await db.secrets.deleteMany({ where: { token: SECRET } });
      await db
        .transaction(async (tx) => {
          await tx.secrets.insert({ data: { token: "undone" } });
          throw new Error(SECRET);
        })
        .catch(() => undefined);
    },
  );
  runtime.close();
  await active.close();
  const admitted = records
    .map((record) => admitObservabilityRecord(record, policy))
    .filter((record): record is RedactedObservabilityRecord => record !== undefined);
  return {
    admitted,
    duplicate,
    traces: otlpPayload("billing", admitted, "traces"),
    logs: otlpPayload("billing", admitted, "logs"),
  };
}

for (const mode of ["off", "development-redacted"] as const)
  for (const statements of ["text", "off"] as const)
    test(`a secret parameter appears nowhere (redaction ${mode}, statements ${statements})`, async () => {
      const result = await run(mode, statements);
      // The handler still receives the driver's own error.
      expect(String(result.duplicate)).toMatch(/unique|constraint/i);
      // The bounded span failure itself is covered by packages/relkit/tests/database.
      expect(JSON.stringify(result)).not.toContain(SECRET.slice(0, 20));
      const logs = JSON.stringify(result.logs);
      expect(logs).toContain("RELKIT_DB_SLOW_QUERY");
      expect(logs).toContain("RELKIT_DB_REPEATED_STATEMENT");
    });

test("database spans carry the entry key, the entity and the target in OTLP", async () => {
  const { traces } = await run("off", "text");
  const spans = (
    traces as {
      resourceSpans: { scopeSpans: { spans: { name: string; attributes: object[] }[] }[] }[];
    }
  ).resourceSpans.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans));
  const insert = spans.find((span) => span.name === "relkit.database.insert")!;
  const attributes = Object.fromEntries(
    (insert.attributes as { key: string; value: Record<string, unknown> }[]).map((item) => [
      item.key,
      Object.values(item.value)[0],
    ]),
  );
  expect(attributes).toMatchObject({
    "relkit.database.profile": "billing",
    "relkit.database.entity": "Secret",
    "relkit.database.target": "primary",
    "db.system.name": "sqlite",
    "db.namespace": "billing",
    "db.collection.name": "Secret",
    "db.operation.name": "insert",
  });
  expect(JSON.stringify(spans)).toContain("db.statement");
});

test("a failed call and a rolled-back transaction have an error status in OTLP", async () => {
  const { traces } = await run("off", "text");
  type OtlpSpan = { name: string; status: { code: number; message?: string } };
  const spans = (
    traces as { resourceSpans: { scopeSpans: { spans: OtlpSpan[] }[] }[] }
  ).resourceSpans.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans));
  const codes = (name: string) =>
    spans.filter((span) => span.name === name).map((span) => span.status.code);
  // The duplicate insert fails; the first succeeds and keeps an unset status.
  expect(codes("relkit.database.insert").sort()).toEqual([0, 0, 2]);
  expect(spans.find((span) => span.name === "relkit.database.transaction")!.status).toEqual({
    code: 2,
    message: "defect",
  });
});
