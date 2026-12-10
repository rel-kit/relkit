---
"relkit": minor
"@relkit/cli": minor
"@relkit/inngest": minor
---

Breaking: the `logging` option of `defineTask`, deprecated since 0.9.2, is removed. It never had an effect. `defineTask` now throws a `TypeError` that names the replacement, the option is a type error, and `relkit check` no longer warns with `RELKIT_DEPRECATED_TASK_LOGGING` (its error page stays). To keep a value out of recorded telemetry, list its key in `telemetry.redaction.redactKeys` of `defineApp`. Before: `defineTask({ id: "orders.export", logging: { level: "info", redact: ["input.token"] }, handler })` After: `defineTask({ id: "orders.export", handler })`
