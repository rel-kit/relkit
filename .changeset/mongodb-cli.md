---
"@relkit/cli": minor
---

`relkit add database --driver mongo` writes a `mongo()` entry and installs `@relkit/mongodb`; `relkit docker` writes a MongoDB service (`mongodb-atlas-local`, a single-node replica set with vector search) for it; the generated server, the migrate entry and `relkit db migrate` open `mongo()` entries, and `relkit db migrate create` on one writes a blank migration to fill by hand; `relkit check` reports a missing `@relkit/mongodb` as `RELKIT_DB_DEPENDENCY`.
