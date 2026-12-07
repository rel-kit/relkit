---
"relkit": minor
---

Labs: `defineView(name, fields, { query, view, reads })` declares a read-only entity backed by a query: a virtual entity, a database view (`view: true`) or a Postgres materialized view (`view: { materialized: true }`, with `refresh`), created by migrations. Its repository has only the read methods, and the graph records the entities it reads. The guide is at `/docs/modules/database/views`.
