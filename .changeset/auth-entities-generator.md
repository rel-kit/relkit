---
"@relkit/cli": minor
---

Add the auth entity generator: it turns Better Auth's `getAuthTables` into `relkit/database` entities with fixed mapping rules (`string`, `number`, `bigint`, `boolean`, `date`, `json`, `string[]`, `number[]`, enums, nullable, unique, indexed, references with each delete rule, table indexes, pinned table and column names, string or numeric ids), with a schema hash in the header. A type with no rule fails with `RELKIT_AUTH_FIELD_UNSUPPORTED` and writes nothing.
