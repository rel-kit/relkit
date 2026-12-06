---
"relkit": patch
---

`defineApp` accepts `telemetry.database`: `statements` (`"text"` or `"off"`), `slowQueryMs` (200 by default), `maxStatementsPerSpan` (50) and `longTransactionMs` (5000). `defineApp` and the graph validator reject an unknown option or a wrong value, and the types reject them too. When one invocation runs the same statement shape more than 10 times, as a loop that reads one row per item does, one `RELKIT_DB_REPEATED_STATEMENT` warning names the function and the statement.
