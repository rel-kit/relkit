# vector-search Specification

## Purpose

Defines Core vector search: vector fields and indexes on Postgres (pgvector) and MongoDB, nearest-neighbour queries through `findNearest`, and each database's own result field (`distance` on Postgres, `score` on MongoDB).

## Requirements

### Requirement: Vector search is Core

Vector search SHALL be a Core feature on Postgres and MongoDB, covered by the stability policy, without the
`@experimental` tag. It SHALL be tested on every Tier 1 runtime against a live database of each kind and SHALL
have a docs guide in the release that adds it.

#### Scenario: Maturity table is published

- **WHEN** the maturity page is built
- **THEN** it lists vector search as Core

### Requirement: Vector field and index

An entity SHALL declare a vector with `t.vector(dimensions)` and its index in `indexes`, with `type: "vector"`,
a `distance` and optional `filterBy` fields. The same declaration SHALL serve Postgres and MongoDB.

#### Scenario: A vector on Postgres

- **WHEN** an entity declares `embedding: t.vector(1536).optional()` with a cosine vector index
- **THEN** the generated migration creates a `vector(1536)` column and an HNSW index with `vector_cosine_ops`

### Requirement: Nearest-neighbour search

A repository of an entity with a vector field SHALL provide `findNearest({ field, to, where, limit })`, which
returns the nearest rows first. Each row SHALL carry the database's own result field, without conversion: on
Postgres `distance`, where lower is closer; on MongoDB `score`, where higher is closer.

#### Scenario: A filtered search

- **WHEN** a handler calls `findNearest` with `where: { organizationId }` and `limit: 5`
- **THEN** it returns up to five rows of that organization, nearest first

#### Scenario: Result field on Postgres

- **WHEN** `findNearest` runs on a Postgres entry
- **THEN** each row carries `distance`, and the rows are in ascending order of `distance`

#### Scenario: Result field on MongoDB

- **WHEN** `findNearest` runs on a MongoDB entry
- **THEN** each row carries `score`, and the rows are in descending order of `score`

### Requirement: Postgres results are complete and safe to build

On Postgres, `findNearest` SHALL exclude rows whose vector is null, and SHALL use an iterative index scan when
`where` is present, so that a filtered search is not cut short. The migration generator SHALL create the
`vector` extension before the first vector column, and SHALL create a vector index concurrently in a
non-transactional migration. `relkit check` SHALL fail when an indexed vector has more than 2,000 dimensions
and is not declared as half precision.

#### Scenario: The scan setting does not leak

- **WHEN** a filtered `findNearest` has run on a pooled connection
- **THEN** the next statement on that connection runs with the default scan setting

#### Scenario: Few rows match the filter

- **WHEN** 50 of 5,000 rows match the filter and the limit is 10
- **THEN** ten rows are returned

#### Scenario: A row without an embedding

- **WHEN** a row's vector is null
- **THEN** `findNearest` does not return it

#### Scenario: A large embedding

- **WHEN** an entity indexes `t.vector(3072)` at full precision
- **THEN** `relkit check` fails and names the field and the half-precision option

### Requirement: The pgvector version is checked

A filtered `findNearest` needs pgvector 0.8.0 or later. RelKit SHALL read the installed version on first use
and SHALL fail with `RELKIT_DB_VECTOR_VERSION`, naming the installed and the needed version, when it is older.

#### Scenario: An old pgvector

- **WHEN** a handler calls `findNearest` with `where` on a Postgres whose pgvector is 0.7
- **THEN** the call fails with `RELKIT_DB_VECTOR_VERSION` and names both versions

### Requirement: MongoDB filters and indexes are declared

On MongoDB, `relkit check` SHALL fail when `findNearest` filters on a field that the index's `filterBy` does
not list. The migration SHALL create the `vectorSearch` search index. The docs SHALL say that new rows are not
searchable at once.

#### Scenario: An undeclared filter field

- **WHEN** `findNearest` filters on a field missing from `filterBy`
- **THEN** `relkit check` fails and names the field and the index

### Requirement: The vector is never recorded

`findNearest` SHALL have its own span label. Telemetry SHALL record the dimensions, the limit and the distance
metric, and SHALL NOT record the vector. RelKit SHALL NOT call an embedding model inside a write.

#### Scenario: A search is traced

- **WHEN** a traced function calls `findNearest`
- **THEN** its span shows dimensions, limit and metric, and no record holds the vector
