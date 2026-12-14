# auth-entities Specification

## Purpose

Defines how Better Auth's tables become RelKit entities: generated from the Better Auth config with fixed field-type rules, kept in sync by the auth commands, and checked by `relkit check` and `relkit dev`.

## Requirements

### Requirement: Auth entities are generated from the Better Auth config

RelKit SHALL generate the auth entities from the tables that the application's Better Auth config declares,
read through `getAuthTables`, into one file of the database service that stores them. The file SHALL carry a
header that says it is generated and a hash of the config's tables, and SHALL export `authEntities`, a map
keyed by name that the database service registers. The file SHALL NOT be edited by hand.

#### Scenario: Entities are registered

- **WHEN** the database service declares `entities: { ...authEntities, profiles: Profile }`
- **THEN** `database.authUsers.findOne(...)` is typed and works

#### Scenario: The same config on two machines

- **WHEN** the generator runs twice on the same config
- **THEN** both runs write the same bytes

### Requirement: Field types map one to one

Each Better Auth field type SHALL map to exactly one field builder: `string` to `t.string()`, `number` to
`t.integer()`, a `number` marked `bigint` to `t.bigint()`, `boolean` to `t.boolean()`, `date` to
`t.datetime()`, `json` to `t.json()`, `string[]` and `number[]` to `t.json()` holding a JSON array, and a list
of values to `t.enum([...])`. A config with `advanced.database.generateId: "serial"` SHALL give `id: t.id()`
and integer reference columns.

#### Scenario: A custom role field

- **WHEN** the config declares `user.role` with `type: ["user", "admin"]`
- **THEN** `AuthUser` has `role: t.enum(["user", "admin"])`

### Requirement: A field type with no rule fails the generator

A Better Auth field type with no mapping rule SHALL fail the generator with `RELKIT_AUTH_FIELD_UNSUPPORTED`,
naming the table, the field and the type. The generator SHALL write nothing in that case.

#### Scenario: A type with no rule

- **WHEN** a plugin declares a field whose type has no mapping rule
- **THEN** the generator writes nothing and fails with `RELKIT_AUTH_FIELD_UNSUPPORTED`

### Requirement: Constraints, references and names map one to one

`required: false` SHALL become `.optional()`, `unique` `.unique()` and `index` `.index()`. A reference SHALL
become a `belongsTo` with its column, with a `hasMany` on the other side, and `onDelete` SHALL become the
relation's `onDelete`. `fieldName` and `modelName` SHALL become pinned column and table names. A `defaultValue`
SHALL NOT become a database default. An entity without an `id` field SHALL get `id: t.string().primary()`.

#### Scenario: The organization plugin

- **WHEN** the config enables `organization()`
- **THEN** the file gains `AuthOrganization`, `AuthMember` and `AuthInvitation`, `AuthSession` gains
  `activeOrganizationId`, and `member.userId` is a `belongsTo` to `AuthUser` with column `userId`

#### Scenario: A default value

- **WHEN** a field has `defaultValue: "member"`
- **THEN** the entity field has no database default

### Requirement: Delete rules and table indexes map one to one

A reference without `onDelete` SHALL get `onDelete: "cascade"`, as Better Auth's own migrator writes. A table's
`indexes` SHALL become the entity's indexes and unique constraints, with their names.

#### Scenario: A plugin reference with no delete rule

- **WHEN** the organization plugin declares `member.userId` with `references` and no `onDelete`
- **THEN** the generated relation has `onDelete: "cascade"`

#### Scenario: A table index

- **WHEN** a plugin table declares `indexes: [{ fields: ["organizationId", "email"], unique: true }]`
- **THEN** the entity has a unique constraint on those two fields with the index's name

### Requirement: Auth commands

`relkit add auth <plugin>` SHALL add the plugin to the Better Auth config, regenerate the entities and create
one migration. `relkit auth generate` SHALL regenerate the entities and create the migration after a hand edit.
`relkit remove auth <plugin>` SHALL do the reverse. No command SHALL apply a migration, and a migration that
drops tables SHALL never be applied automatically.

#### Scenario: A plugin is added

- **WHEN** a developer runs `relkit add auth organization`
- **THEN** the config, the entity file and one migration change, the output lists the added entities and
  columns, and the next step it names is `relkit db migrate up`

#### Scenario: A plugin is removed

- **WHEN** a developer runs `relkit remove auth organization`
- **THEN** a migration that drops its tables is created and not applied

### Requirement: Stale entities fail the check

`relkit check` and `relkit dev` SHALL compare the config's tables with the hash in the generated file, and
SHALL fail with `RELKIT_AUTH_ENTITIES_STALE` when they differ, listing the missing entities and fields and the
command `relkit auth generate`.

#### Scenario: The config was edited by hand

- **WHEN** `better-auth.ts` enables a plugin and the entity file was generated without it
- **THEN** the check fails, names the missing entities and columns, and names the command

### Requirement: RelKit owns the Better Auth adapter

`@relkit/better-auth` SHALL connect Better Auth through an adapter that RelKit owns, on the session of the
current invocation. The adapter SHALL register a schema check, so that startup fails with
`RELKIT_AUTH_SCHEMA_MISMATCH` and names each table or column the database lacks. Auth queries SHALL appear in
the trace of the function that caused them, under the `auth.*` labels. A Better Auth instance that configures
its own database SHALL be used unchanged, and no entity SHALL be generated for it.

#### Scenario: Sign-up and session

- **WHEN** a user signs up, signs in and a function calls `context.auth.getSession()`
- **THEN** each step works on Bun and on Node, and its queries are in the request's trace

#### Scenario: A column is missing

- **WHEN** the database lacks a column the entities declare
- **THEN** startup fails with `RELKIT_AUTH_SCHEMA_MISMATCH` and names the table and the column

### Requirement: Custom fields come from the config

A custom auth field SHALL be declared in the Better Auth config. Regeneration SHALL add it to the entity and
create its migration.

#### Scenario: A field is added

- **WHEN** the config adds `user.additionalFields.locale` and `relkit auth generate` runs
- **THEN** `AuthUser` has `locale: t.string().optional()` and a migration adds the column

### Requirement: Application entities relate to auth entities

Generated auth entities SHALL be ordinary entities that an application entity can relate to with full types.

#### Scenario: A project belongs to an organization

- **WHEN** `Project` declares `organization: () => t.belongsTo(AuthOrganization)`
- **THEN** it type-checks and `populate: ["organization"]` loads the organization

### Requirement: Existing auth tables are adopted unchanged

For a database that already holds Better Auth's tables, the generated entities SHALL preserve the existing
table and column names, so that adopting the schema changes no table.

#### Scenario: An application that had auth on Drizzle

- **WHEN** entities are generated and `relkit db migrate create --initial` runs
- **THEN** the initial migration is recorded as executed and `relkit db migrate status --check` passes

### Requirement: Auth requests have their own session

A request to the `/api/auth` mount is not a function invocation. It SHALL get its own session, and each of
its writes SHALL commit on its own unless Better Auth opens a transaction.

#### Scenario: A request to the auth mount

- **WHEN** a client calls `/api/auth/sign-in/email`
- **THEN** the request runs on its own session, and its session row is committed when the response is sent
