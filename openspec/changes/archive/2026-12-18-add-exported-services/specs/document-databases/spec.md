# Spec Delta

## MODIFIED Requirements

### Requirement: MongoDB migrations are written by hand

`relkit db migrate create` SHALL write a blank migration for a MongoDB service, because no schema diff exists
for it. `relkit db migrate up` SHALL create the declared indexes of every entity registered in the service
before it runs the migrations, the entities of imported services bound to that service included under their
prefixed collection names, so an application never writes an imported entity's migration by hand.

#### Scenario: A migration is created for MongoDB

- **WHEN** `relkit db migrate create --database documents` runs
- **THEN** a blank migration file is written and the output says it must be filled by hand

#### Scenario: An import is bound to MongoDB

- **WHEN** an import whose export supports MongoDB is bound to `documents` and
  `relkit db migrate up --database documents` runs
- **THEN** the import's prefixed collections exist with their declared indexes, and the migration file
  `relkit db migrate create` wrote for them is blank

#### Scenario: An upgrade adds an index

- **WHEN** an imported package is upgraded to a version that declares one more index and
  `relkit db migrate up --database documents` runs
- **THEN** that index is created on the import's collection, with no migration file written for it
