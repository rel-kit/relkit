# Spec Delta

## MODIFIED Requirements

### Requirement: MongoDB migrations are written by hand

`relkit db migrate create` SHALL write a blank migration for a MongoDB service, because no schema diff exists
for it. For the entities of imported services bound to that service it SHALL instead write the
collections and declared indexes that the migration history does not yet record, so an application
never writes an imported entity's migration by hand.

#### Scenario: A migration is created for MongoDB

- **WHEN** `relkit db migrate create --database documents` runs
- **THEN** a blank migration file is written and the output says it must be filled by hand

#### Scenario: An import is bound to MongoDB

- **WHEN** an import whose export supports MongoDB is bound to `documents` and
  `relkit db migrate create --database documents` runs
- **THEN** the migration creates the import's collections and their declared indexes

#### Scenario: An upgrade adds an index

- **WHEN** an imported package is upgraded to a version that declares one more index and
  `relkit db migrate create --database documents` runs
- **THEN** the migration creates that index only
