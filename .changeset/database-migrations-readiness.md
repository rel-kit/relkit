---
"relkit": patch
"@relkit/cli": patch
---

`relkit build` lists the migrations of each `relkit/database` service in the build, and the server checks them at startup on the service's own connection, applying nothing. While one is pending, the server is not ready and logs `RELKIT_DB_MIGRATION_PENDING` naming the service and the command; when the database holds migrations the build does not list, it is ready and logs one `RELKIT_DB_MIGRATION_UNKNOWN` warning. A database that cannot be opened keeps the server not ready, as before.
