# observability Delta

## ADDED Requirements

### Requirement: Database calls keep a fixed label set

Each repository call SHALL be recorded as a `relkit.database.<op>` span under its function, with the operation
taken from a fixed set: `acquire`, `close`, `findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`,
`transaction`, `extension` for custom methods, `count`, `query` for raw SQL through the session, and `migrate`.
The existing span names SHALL NOT change.

#### Scenario: Existing database-call views

- **WHEN** the Inspector's database-call tests run after the replacement
- **THEN** they pass unchanged

#### Scenario: A custom method

- **WHEN** a handler calls an entity's extension
- **THEN** its span is labelled `database.extension`

### Requirement: Statements are recorded as text

Each SQL statement SHALL be recorded as an event on the active database span, with its text, its duration and
whether it ran on the primary or a replica. Parameters SHALL be recorded only in `development-redacted` mode,
after redaction and within the byte limit. A span SHALL hold at most the configured number of statements and
SHALL report the rest as dropped. A query MAY carry a `label` that is shown with its statement.

#### Scenario: A secret parameter

- **WHEN** a synthetic secret is passed as a query parameter
- **THEN** it appears in no record, diagnostic or exporter payload, in every telemetry mode

### Requirement: MikroORM's parameter logging stays off

RelKit SHALL keep MikroORM's `query-params` logger namespace off in every mode, because it writes parameter
values into the statement text that RelKit records.

#### Scenario: The parameter namespace is turned on

- **WHEN** a test turns on MikroORM's `query-params` namespace through RelKit's logger
- **THEN** the test fails, because RelKit never enables it

#### Scenario: More statements than the limit

- **WHEN** one span runs more statements than `maxStatementsPerSpan`
- **THEN** the first ones are kept and the span reports how many were dropped

#### Scenario: A driver error

- **WHEN** a driver error message contains SQL and row values
- **THEN** the trace holds a bounded message and the handler receives the original error

### Requirement: Database attributes are bounded

Every database span SHALL carry `relkit.database.profile` (the entry key), `relkit.database.entity` and
`relkit.database.target` (`primary` or `replica`), and their OpenTelemetry `db.*` names on OTLP export. Row
ids, parameter values and result rows SHALL NOT be attributes.

#### Scenario: A span is exported

- **WHEN** a database span is exported over OTLP
- **THEN** it carries the entry key, the entity name and the target, and no row id or value

### Requirement: Transactions, changes and slow queries are recorded

The transaction of an invocation SHALL be recorded as a `relkit.database.transaction` span with a commit or
rollback outcome. Each write's record SHALL carry counts of `creates`, `updates` and `deletes` per entity, or
the reported row count for a bulk method or `database.query`. A
statement slower than the configured threshold SHALL produce a `warn` record through the application's logger,
linked to its trace. Each migration applied by `relkit db migrate` SHALL produce one record.

#### Scenario: A handler rolls back

- **WHEN** a handler writes and then throws
- **THEN** the transaction span shows a rollback and wraps the handler's writes

#### Scenario: A slow statement

- **WHEN** a statement takes longer than `slowQueryMs`
- **THEN** one `warn` record is written with the statement text and its trace id

### Requirement: Database telemetry is configured in one place

`defineApp` SHALL accept `telemetry.database` with `statements` (`"off"` or `"text"`), `slowQueryMs`,
`maxStatementsPerSpan` and `longTransactionMs`. A diagnostic SHALL fire when one invocation repeats the same statement shape more
than a set number of times.

#### Scenario: Statements are turned off

- **WHEN** `telemetry.database.statements` is `"off"`
- **THEN** database spans are recorded without statement events

#### Scenario: A repeated statement

- **WHEN** one invocation runs the same statement shape once per row of a list
- **THEN** one diagnostic names the function and the statement shape
