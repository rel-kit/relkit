---
"relkit": minor
"@relkit/cli": minor
---

`defineFunction` and `defineEventFunction` take `transaction: "per-call" | "invocation"`. `"invocation"`, the default, commits a call's writes together; `"per-call"` commits each write on its own, keeps a row written before a declared error, and is the default for a streaming output and an agent function. An invocation that holds its transaction past `telemetry.database.longTransactionMs` (5000 ms by default) logs `RELKIT_DB_LONG_TRANSACTION` once; the transaction is not cut.
