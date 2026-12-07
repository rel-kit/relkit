---
"@relkit/cli": patch
---

The generated server passes `telemetry.database`, its Effect instrumentation and its log collector to each `relkit/database` service, so database calls count in the execution metrics and slow-query and repeated-statement records reach the logs workspace linked to their trace.
