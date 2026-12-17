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
write the first migration. `--export <service>` SHALL pick an export when the package has several.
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

- **WHEN** `--from` names a package with two exports and `--export` is not given
- **THEN** the command asks which one, or fails listing both when it cannot ask

### Requirement: An import offers its suggested mounts

`relkit add service <name> --from <package>` SHALL offer each mount the contract suggests and SHALL
write an ordinary file for each one accepted. It SHALL mount nothing headless unless a flag asks, and
SHALL overwrite no file and no served method and path.

#### Scenario: A suggested middleware is enabled

- **WHEN** `relkit add service analytics --from @acme/relkit-posthog` runs, the contract suggests
  `track` at `*`, and the developer accepts it at the default path
- **THEN** `src/routes/middleware/analytics-track.middleware.ts` has
  `defineMiddleware("*", "analytics.track")`

#### Scenario: Suggested routes under another prefix

- **WHEN** the contract suggests `POST /webhook` and the developer mounts the routes under `/pay`
- **THEN** `src/routes/pay/webhook/route.ts` names `payments.handleWebhook` and nothing is written under
  `src/routes/payments`

#### Scenario: A headless run mounts nothing unless told

- **WHEN** the command runs without a terminal and without `--middleware`, `--routes` or `--yes`
- **THEN** it writes no mount file and prints the flags that would mount each suggestion

#### Scenario: A mount would overwrite

- **WHEN** a suggested mount's file, or its method and path, already exists
- **THEN** the command asks for another path or prefix, or fails headless before writing anything and
  names the flag

### Requirement: Every export of a package can be imported at once

`relkit add service --from <package> --all` SHALL import every export of the package into a folder
named after the export and SHALL bind siblings to each other.

#### Scenario: Two exports

- **WHEN** `relkit add service --from relkit-moyasar --all` runs
- **THEN** `src/services/moyasar` and `src/services/subscriptions` exist and `subscriptions` is bound to
  `moyasar`

#### Scenario: A missing sibling

- **WHEN** `relkit add service billing --from relkit-moyasar --export subscriptions` runs and no
  folder imports `moyasar`
- **THEN** the command offers to import `moyasar` first

### Requirement: A service's middleware can be mounted later

`relkit add middleware <service>.<word>` SHALL write `src/routes/middleware/<service>-<word>.middleware.ts`
that mounts it at `--path`, else at the contract's suggested path, else at the path it asks for. It
SHALL work for the middleware of any service.

#### Scenario: Enabling analytics after the import

- **WHEN** `relkit add middleware analytics.track --path "/api/*"` runs
- **THEN** the file mounts `analytics.track` at `/api/*` and `relkit check` passes

#### Scenario: An unknown name

- **WHEN** the name is not middleware a service owns
- **THEN** the command writes nothing and lists the middleware that exist

### Requirement: An import is brought up to date after an upgrade

`relkit add service <name> --from <package> --update` SHALL add a stub for each new required prop and
hook to the existing `service.ts`, check the bindings again, offer the suggested mounts that are new in the contract and report what
changed. It SHALL keep
every line the developer wrote.

#### Scenario: A new required hook

- **WHEN** an upgrade adds the required hook `getTaxRate` and `--update` runs
- **THEN** `service.ts` gains a typed `getTaxRate` stub and every existing option is unchanged

#### Scenario: Nothing to do

- **WHEN** `--update` runs and the contract asks for nothing new
- **THEN** the file is not rewritten and the output says the import is up to date

### Requirement: An import can be removed

`relkit remove service <name>` SHALL remove an imported service's folder, its lines in
`.env.example` and the mount files that name only that service, SHALL keep its tables, and SHALL refuse a service that is not an import.
`--drop-tables` SHALL also write a migration that drops the tables.

#### Scenario: An import is removed

- **WHEN** `relkit remove service payments` runs
- **THEN** the folder and the two variables are gone, the tables remain, and the output names every
  application file that still refers to `payments`

#### Scenario: An ordinary service

- **WHEN** `relkit remove service orders` runs and `orders` is not an import
- **THEN** the command changes nothing and says it removes imported services only

### Requirement: A version's changes can be read before installing it

`relkit service diff <name> --to <version>` SHALL compare the installed contract of an import, or of an
exported service in a package, with the contract of `<version>` read from the configured registry,
SHALL group what the application must act on apart from other removals and additions, and SHALL exit 0
and write nothing whatever it finds.

#### Scenario: A new required variable

- **WHEN** `relkit service diff payments --to 1.6.0` runs and 1.6.0 reads `MOYASAR_REGION`
- **THEN** the output lists `MOYASAR_REGION` under what to act on, and no file changes

#### Scenario: A removed function the application calls

- **WHEN** 2.0.0 removes `refund` and an application function lists `payments.refund`
- **THEN** the output lists `refund` under what to act on and names that function

#### Scenario: An unknown version

- **WHEN** `--to` names a version the registry does not have
- **THEN** the command prints the registry's answer and exits non-zero

### Requirement: A contract can be printed

`relkit service info <package>[@<version>]` SHALL print each export's props, hooks, requirements,
variables, entities, public members, events and suggested mounts from its contract, from the installed
package or the registry. Given an import's folder it SHALL also print the import's bindings.

#### Scenario: Before importing

- **WHEN** `relkit service info relkit-moyasar@2.0.0` runs in an application that does not have it
- **THEN** it prints the contract of 2.0.0 and installs nothing

#### Scenario: An import

- **WHEN** `relkit service info payments` runs
- **THEN** it prints the contract of the installed package and the entry each requirement is bound to

### Requirement: An import warns about missing provenance

`relkit add service --from` and `--update` SHALL print one warning when the installed version has no
provenance attestation or the registry cannot tell, and SHALL NOT block or change anything because of it.

#### Scenario: No provenance

- **WHEN** `relkit add service payments --from relkit-moyasar` installs a version without provenance
- **THEN** the import completes and the output has one warning naming the package and version

### Requirement: The library build is part of the CLI contract

`relkit build` SHALL build a library in a project with an exported service and a server otherwise, and
SHALL say which it built. The CLI
reference SHALL document the build, the new `add service` flags, `add middleware`, `service diff`, `service info` and `remove
service`.

#### Scenario: A library build

- **WHEN** `relkit build` runs in a package project
- **THEN** the output says it built a library and `.relkit/build` holds no server
