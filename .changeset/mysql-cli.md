---
"@relkit/cli": minor
---

`relkit add database --driver mysql` writes a `mysql()` entry and installs `@relkit/mysql`; `relkit docker` writes a MySQL 8.4 service for it; the generated server and `relkit db migrate` open `mysql()` entries; `relkit check` reports a database entry whose driver package is not installed as `RELKIT_DB_DEPENDENCY`; a failed migration no longer claims a rollback on MySQL.
