---
"@relkit/drizzle": minor
"relkit": minor
"@relkit/testing": minor
---

New: `defineDrizzleService({ schema })` without `client` opens its client from the application's `database` entry and RelKit closes it at shutdown; `connection` picks another entry, and a given `client` still wins. New `sqlite()` from `relkit/database` is a `database` entry that reads `DATABASE_PATH`, and `inspector: true` equals `inspector: { enabled: true }`.
