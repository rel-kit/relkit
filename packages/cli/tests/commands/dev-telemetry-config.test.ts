/** Verifies the dev telemetry admission accepts `telemetry.database` and keeps its values. */
import { expect, test } from "bun:test";
import { Effect } from "effect";
import { GRAPH_VERSION } from "relkit/contracts";
import { telemetryConfigurationFromGraphEffect } from "../../src/commands/dev-telemetry-config.js";

const graphWith = (telemetry: unknown) =>
  JSON.stringify({
    contractVersion: GRAPH_VERSION,
    nodes: [
      { kind: "app", id: "app", source: { file: "src/app.ts", line: 1, column: 1 }, telemetry },
    ],
    edges: [],
  });

test("telemetry.database reaches the dev configuration", async () => {
  const database = {
    statements: "off",
    slowQueryMs: 200,
    maxStatementsPerSpan: 10,
    longTransactionMs: 5_000,
  } as const;
  const configuration = await Effect.runPromise(
    telemetryConfigurationFromGraphEffect(graphWith({ database })),
  );
  expect(configuration.database).toEqual(database);
});

test("an invalid telemetry.database option is rejected before it reaches the runtime", async () => {
  const failure = await Effect.runPromise(
    Effect.flip(
      telemetryConfigurationFromGraphEffect(graphWith({ database: { slowQueryMs: -1 } })),
    ),
  );
  expect(String(failure.cause ?? failure)).toContain("database.slowQueryMs");
});
