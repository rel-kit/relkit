---
"relkit": minor
---

New: vector search on Postgres with pgvector. `t.vector(n)` (or `t.vector(n, { precision: "half" })`) is an embedding field, `indexes: [{ on, type: "vector", distance }]` its HNSW index, and `repository.findNearest({ field, to, where, limit })` returns the nearest rows first, each with `distance` (lower is closer), without rows that have no vector; a filtered search uses pgvector's iterative scan (pgvector 0.8.0 or later, else `RELKIT_DB_VECTOR_VERSION`). Generated migrations create the `vector` extension first, and an indexed full-precision vector over 2,000 dimensions fails at `defineEntity`. The span `relkit.database.findNearest` records the dimensions, the limit and the metric, never the vector.
