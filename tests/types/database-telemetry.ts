/**
 * `telemetry.database` of `defineApp`: every option is optional, `statements` takes `"off"` or
 * `"text"`, the thresholds are numbers, and an unknown option or a wrong value is a type error.
 */
import { defineApp, defineEnv } from "relkit/config";

defineApp({ env: defineEnv({}), telemetry: { database: {} } });
defineApp({
  env: defineEnv({}),
  telemetry: {
    redaction: { mode: "development-redacted" },
    database: {
      statements: "off",
      slowQueryMs: 500,
      maxStatementsPerSpan: 20,
      longTransactionMs: 10_000,
    },
  },
});

// @ts-expect-error -- statements is "off" or "text".
defineApp({ env: defineEnv({}), telemetry: { database: { statements: "all" } } });
// @ts-expect-error -- a threshold is a number of milliseconds.
defineApp({ env: defineEnv({}), telemetry: { database: { longTransactionMs: "5s" } } });
// @ts-expect-error -- unknown options are rejected.
defineApp({ env: defineEnv({}), telemetry: { database: { slowQueryThreshold: 200 } } });
