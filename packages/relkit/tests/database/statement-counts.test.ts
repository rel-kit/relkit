/**
 * Whose statements the repeated-statement diagnostic counts. The span runtime lives as long as
 * the server, so a count must belong to the span of its invocation and end with it: kept under
 * the runtime, every request left its statement texts in memory (issue 309).
 */
import { Context, Option } from "effect";
import { afterEach, beforeEach, expect, test } from "vitest";
import { REPEATED_STATEMENT_LIMIT } from "../../src/database/database-logger.js";
import type { DatabaseTelemetryRecord } from "../../src/database/database-telemetry.types.js";
import { createSpanId, createTraceId } from "../../src/contracts/index.js";
import {
  type RelkitSpan,
  runInExecutionContext,
  SpanRuntime,
  startRootSpan,
} from "../../src/invocation/index.js";
import { openTraced } from "./telemetry-harness.js";

let active: Awaited<ReturnType<typeof openTraced>>;
let records: DatabaseTelemetryRecord[];
/** One runtime for every request of a test, as in a server. */
let runtime: SpanRuntime;

beforeEach(async () => {
  records = [];
  active = await openTraced({ log: (record) => records.push(record) });
  runtime = new SpanRuntime({
    ids: { next: (kind) => (kind === "trace" ? createTraceId() : createSpanId()) },
  });
});
afterEach(() => active.close());

/** Starts a span under another, carrying an invocation ID when it is an invocation's own. */
function child(parent: RelkitSpan, invocationId?: string): RelkitSpan {
  return runtime.start(
    {
      name: "child",
      parent: Option.some(parent),
      annotations: Context.empty(),
      links: [],
      startTime: 1n,
      kind: "internal",
      root: false,
      sampled: true,
    },
    invocationId === undefined ? {} : { "relkit.invocation.id": invocationId },
  );
}

/** Repeats one statement shape in the execution context of a span. */
function repeat(span: RelkitSpan, times: number, invocationId?: string): Promise<void> {
  return runInExecutionContext(
    { span, runtime, ...(invocationId === undefined ? {} : { invocationId }) },
    async () => {
      for (let id = 1; id <= times; id += 1) await active.context.users.findOne({ where: { id } });
    },
  );
}

/** The repeated-statement diagnostics written so far. */
function repeated(): DatabaseTelemetryRecord[] {
  return records.filter((record) => record.fields.code === "RELKIT_DB_REPEATED_STATEMENT");
}

test("a count ends with its request and is not carried to the next one", async () => {
  for (let request = 0; request < 3; request += 1)
    await repeat(startRootSpan(runtime, "GET /raw", "server"), REPEATED_STATEMENT_LIMIT);
  expect(repeated()).toHaveLength(0);
});

test("the spans of one invocation share its count", async () => {
  const invocation = child(startRootSpan(runtime, "POST /orders", "server"), "inv-1");
  await repeat(child(invocation), REPEATED_STATEMENT_LIMIT, "inv-1");
  await repeat(child(child(invocation)), 1, "inv-1");
  expect(repeated()).toHaveLength(1);
});

test("a cache or email call inside an invocation adds to the invocation's count", async () => {
  const invocation = child(startRootSpan(runtime, "POST /orders", "server"), "inv-1");
  for (let call = 0; call <= REPEATED_STATEMENT_LIMIT; call += 1)
    await repeat(child(invocation, "inv-1"), 1, "inv-1");
  expect(repeated()).toHaveLength(1);
});

test("an invocation called by another has its own count", async () => {
  const outer = child(startRootSpan(runtime, "POST /orders", "server"), "inv-1");
  await repeat(outer, REPEATED_STATEMENT_LIMIT, "inv-1");
  await repeat(child(outer, "inv-2"), REPEATED_STATEMENT_LIMIT, "inv-2");
  expect(repeated()).toHaveLength(0);
});
