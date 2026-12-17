# Spec Delta

## ADDED Requirements

### Requirement: Imported entities join the bound database service

The entities of an imported service SHALL be registered in the database service the import is bound to
without an entry in that service's `entities` map. Each SHALL take the import's folder as a prefix on
its entity name, its table and its accessor, and SHALL be listed in the Inspector and the generated
types. Relations between entities of one import SHALL keep working.

#### Scenario: A payment entity

- **WHEN** the export has the entity `Payment` with the table `payment`, registered as `payments`, and
  the import's folder is `payments`
- **THEN** the application has the table `payments_payment` and the accessor
  `context.database.paymentsPayments`

#### Scenario: The application has an entity of the same name

- **WHEN** the application has its own entity `Payment` with the table `payment`
- **THEN** both exist side by side and neither changes the other

#### Scenario: A table name is taken

- **WHEN** the application already has a table named `payments_payment`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONFLICT` and suggests another folder name

### Requirement: The application reads imported entities and does not write them

The application's repository of an imported entity SHALL offer the read methods only. A write from
outside the import SHALL be a type error and SHALL fail at run time with
`RELKIT_SERVICE_IMPORT_WRITE_DENIED`. Raw SQL is outside this rule.

#### Scenario: A read

- **WHEN** an application function calls `context.database.paymentsPayments.findMany({ limit: 20 })`
- **THEN** it returns typed rows

#### Scenario: A write

- **WHEN** an application function calls `context.database.paymentsPayments.update(…)`
- **THEN** type-checking reports that `update` does not exist, and the same call made untyped fails
  with `RELKIT_SERVICE_IMPORT_WRITE_DENIED` and writes nothing

### Requirement: An imported service reaches only its own entities

Inside an imported service `context.database` SHALL hold the import's own entities, under the keys the
package registered them with, and nothing else of the database service.

#### Scenario: The package's own accessor

- **WHEN** package code calls `context.database.payments.insert(…)` inside the import `payments`
- **THEN** the row is written to `payments_payment`

#### Scenario: An application table

- **WHEN** package code reads `context.database.customers`
- **THEN** the accessor is `undefined`, whatever the application's database service registers

#### Scenario: A hook reads application data

- **WHEN** a hook the import implements declares `databases: ["database"]` and reads `customers`
- **THEN** it reads the application's table, because a hook runs as application code

#### Scenario: A hook writes an imported table

- **WHEN** a hook the import implements calls `context.database.paymentsPayments.update(…)`
- **THEN** type-checking reports that `update` does not exist, and the same call made untyped fails
  with `RELKIT_SERVICE_IMPORT_WRITE_DENIED`, because only the import's own members write its tables
