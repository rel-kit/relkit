# entity-views-filters-audit Specification

## Purpose
Defines the Labs entity capabilities of `relkit/database`: filters that decide which rows are visible (tenant filters first), read-only views, entity hooks, and an audit trail of changed field names, each moving to Core only by the stated rule.

## Requirements

### Requirement: These capabilities are Labs

Filters, views, entity hooks and the audit trail SHALL each be a Labs feature until it is tested on every Tier
1 runtime and has a docs guide.

#### Scenario: A capability is promoted

- **WHEN** one of them meets the bar for Core
- **THEN** it moves in one pull request that changes the maturity table, its tags and its docs badge

### Requirement: Filters decide which rows are visible

An entity SHALL accept `filters`, each a named `where` that MAY be on by default. An enabled filter SHALL apply
to every query of that entity and to relation loading.

#### Scenario: A default filter

- **WHEN** `User` declares `filters: { active: { where: { active: true }, default: true } }`
- **THEN** `findOne`, `findMany` and a populated relation return active users only

#### Scenario: A replaced method is not a filter

- **WHEN** an entity replaces `findOne` in `extend` to hide rows and declares no filter
- **THEN** `findMany` still returns those rows

### Requirement: Views are read-only entities

`defineView` SHALL declare a virtual entity backed by a query, or a database view, optionally materialized on
Postgres. A view SHALL be registered in `entities` and SHALL have a read-only repository.

#### Scenario: A view is queried

- **WHEN** a handler calls `findMany` on a registered view
- **THEN** rows are returned, and the repository has no write method

### Requirement: Entity hooks are counted

An entity SHALL accept lifecycle hooks. Each hook run SHALL be counted per entity and hook name, and a hook
that throws SHALL be recorded against the write that ran it.

#### Scenario: A hook throws

- **WHEN** a hook throws during a write
- **THEN** the write fails, the invocation's transaction rolls back, and the record names the entity and the
  hook

### Requirement: The audit trail records fields, not values

An entity with `audit: true` SHALL record, for each change, who made it, from `context.auth`, and which fields
changed. It SHALL NOT record values.

#### Scenario: A row is updated

- **WHEN** a signed-in user updates two fields of an audited entity
- **THEN** one audit record names the user, the entity and the two fields, and holds no value
