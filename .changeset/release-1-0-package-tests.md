---
"@relkit/client": patch
"@relkit/mongodb": patch
"@relkit/mysql": patch
"@relkit/postgres": patch
"@relkit/testing": patch
---

Changed: the TSDoc examples and the agent and event fixtures of `@relkit/testing` use `s` from `relkit/schema`, since `z` is removed in 1.0.0. The other packages change only in their tests: the Postgres and MySQL capability scripts test `RELKIT_DB_LOCK_CONFLICT` and `RELKIT_DB_CONNECTION_FAILED`. No published API of these packages changes.
