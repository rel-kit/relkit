---
"@relkit/cli": patch
---

The generated server gives a nested function call its own hold scope: a publish or a job trigger made in a nested call that fails is dropped, while its caller's are still sent after the commit. A call nested in a nested call joins that call's savepoint. An application whose `relkit/database` service runs on SQLite now builds without `@relkit/postgres` installed.
