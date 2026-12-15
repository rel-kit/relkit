# Spec Delta

## ADDED Requirements

### Requirement: A package project can be created and extended

`create-relkit <directory> --export` SHALL create a package project: a development configuration, one
exported service with its `export.ts`, an entry module that re-exports it, `relkit` as a peer
dependency and the scripts `dev`, `check`, `build` and `test`. `relkit add service <name> --export`
SHALL add another exported service to such a project and re-export it. Both SHALL leave a project that
passes `relkit check` and `relkit build` as written.

#### Scenario: A new package

- **WHEN** `create-relkit relkit-moyasar --export` finishes
- **THEN** `bun run check` and `bun run build` pass in the new directory and `dist/` holds a contract
  for the service `moyasar`

#### Scenario: A second exported service

- **WHEN** `relkit add service subscriptions --export` runs in that project
- **THEN** `src/services/subscriptions/export.ts` exists and the entry module re-exports it

#### Scenario: The flag in an application

- **WHEN** `relkit add service reports --export` runs in a project with no exported service
- **THEN** the service is created with its `export.ts`, and the output says `relkit build` now builds a
  library

### Requirement: An installed export is imported by one command

`relkit add service <name> --from <package>` SHALL write `src/services/<name>/service.ts` with a call to
`importService` that type-checks, bind each requirement (asking when several entries fit), ask for
required props, write a typed stub for each required hook, add the variables to `.env.example` and
write the first migration. `--exported <service>` SHALL pick an export when the package has several.
The command SHALL go through the scaffold transaction and SHALL apply no migration.

#### Scenario: A first import

- **WHEN** `relkit add service payments --from relkit-moyasar` runs in an application with one database
  service, three caches and two storage entries
- **THEN** it asks which cache and which storage entry to use, writes `service.ts`, adds the two
  variables to `.env.example`, writes one migration, and prints what to fill in next

#### Scenario: A headless run cannot choose

- **WHEN** the same command runs without a terminal and without `--cache`
- **THEN** it writes nothing and fails, listing the entries that fit

#### Scenario: A required hook

- **WHEN** the export requires the hook `getCustomer`
- **THEN** `service.ts` has a typed `getCustomer` whose handler throws until it is filled in

#### Scenario: The package is not installed

- **WHEN** `--from` names a package that is not installed
- **THEN** the command writes nothing and prints the install command for the project's package manager

#### Scenario: The package exports several services

- **WHEN** `--from` names a package with two exports and `--exported` is not given
- **THEN** the command asks which one, or fails listing both when it cannot ask

### Requirement: Every export of a package can be imported at once

`relkit add service --from <package> --all` SHALL import every export of the package into a folder
named after the export and SHALL bind siblings to each other.

#### Scenario: Two exports

- **WHEN** `relkit add service --from relkit-moyasar --all` runs
- **THEN** `src/services/moyasar` and `src/services/subscriptions` exist and `subscriptions` is bound to
  `moyasar`

#### Scenario: A missing sibling

- **WHEN** `relkit add service billing --from relkit-moyasar --exported subscriptions` runs and no
  folder imports `moyasar`
- **THEN** the command offers to import `moyasar` first

### Requirement: An import is brought up to date after an upgrade

`relkit add service <name> --from <package> --update` SHALL add a stub for each new required prop and
hook to the existing `service.ts`, check the bindings again and report what changed. It SHALL keep
every line the developer wrote.

#### Scenario: A new required hook

- **WHEN** an upgrade adds the required hook `getTaxRate` and `--update` runs
- **THEN** `service.ts` gains a typed `getTaxRate` stub and every existing option is unchanged

#### Scenario: Nothing to do

- **WHEN** `--update` runs and the contract asks for nothing new
- **THEN** the file is not rewritten and the output says the import is up to date

### Requirement: An import can be removed

`relkit remove service <name>` SHALL remove an imported service's folder and its lines in
`.env.example`, SHALL keep its tables, and SHALL refuse a service that is not an import.
`--drop-tables` SHALL also write a migration that drops the tables.

#### Scenario: An import is removed

- **WHEN** `relkit remove service payments` runs
- **THEN** the folder and the two variables are gone, the tables remain, and the output names every
  application file that still refers to `payments`

#### Scenario: An ordinary service

- **WHEN** `relkit remove service orders` runs and `orders` is not an import
- **THEN** the command changes nothing and says it removes imported services only

### Requirement: The library build is part of the CLI contract

`relkit build` SHALL build a library in a project with an exported service and a server otherwise, and
SHALL say which it built. `--accept-contract` SHALL be accepted only for a library build. The CLI
reference SHALL document the build, the new `add service` flags and `remove service`.

#### Scenario: A library build

- **WHEN** `relkit build` runs in a package project
- **THEN** the output says it built a library and `.relkit/build` holds no server

#### Scenario: The flag on a server build

- **WHEN** `relkit build --accept-contract` runs in an application
- **THEN** the command fails and says the flag applies to packages
