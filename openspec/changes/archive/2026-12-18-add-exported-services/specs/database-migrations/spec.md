# Spec Delta

## ADDED Requirements

### Requirement: Imported entities are in the application's migrations

`relkit db migrate create` SHALL include the entities of imported services in the diff of the database
service they are bound to, and the migration SHALL be the application's: written into its history and
never applied implicitly. No migration SHALL be read from a package.

#### Scenario: The first migration of an import

- **WHEN** an application imports a service with two entities and runs `relkit db migrate create`
- **THEN** the migration creates the two prefixed tables and nothing else

#### Scenario: A package upgrade adds a column

- **WHEN** an imported package is upgraded to a version whose entity has a new column
- **THEN** `relkit check` reports `RELKIT_DB_MIGRATION_PENDING`, naming the import and its installed
  version, and `relkit db migrate create` writes a migration that adds the column

### Requirement: Existing tables can be adopted under the prefix

When the recorded schema has tables with the unprefixed names of an import's entities, the migration
SHALL be able to rename them to the prefixed names instead of creating new tables, on request. The same
SHALL apply when an import's folder is renamed.

#### Scenario: A service that was internal

- **WHEN** an application that has the table `payment` imports the service into `payments` with
  `relkit add service payments --from relkit-moyasar --adopt-tables`
- **THEN** the migration renames `payment` to `payments_payment` and keeps its rows

#### Scenario: No request to adopt

- **WHEN** the same import is added without `--adopt-tables`
- **THEN** the migration creates `payments_payment`, leaves `payment` alone, and the output says the
  unprefixed table exists

### Requirement: Dropping an import's tables is a migration

Removing an import SHALL leave its tables in place. Dropping them SHALL be a migration written on
request, which the application applies like any other.

#### Scenario: Removal with the drop flag

- **WHEN** `relkit remove service payments --drop-tables` runs
- **THEN** a migration that drops the import's tables is written and not applied
