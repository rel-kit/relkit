# application-configuration Delta

## MODIFIED Requirements

### Requirement: Variable names come from the entry key

`postgres()`, `redis()`, `s3()`, `sqlite()`, `mysql()` and `mongo()` SHALL work with no options. The entry
`default` SHALL read the plain names: `DATABASE_URL`, `DATABASE_PATH` for `sqlite()`, `MYSQL_URL` for
`mysql()`, `MONGO_URL` for `mongo()`, `REDIS_URL` and `S3_*`. Any other key of `database`, `cache` or
`storage` SHALL read `<KEY>_<NAME>`, `<KEY>` being the key in upper snake case, and then the plain name: a
named `mysql()` entry reads `<KEY>_MYSQL_URL` then `MYSQL_URL`, and a named `mongo()` entry `<KEY>_MONGO_URL`
then `MONGO_URL`; neither falls back to `DATABASE_URL`. Keys that give one `<KEY>` SHALL fail with
`RELKIT_APP_ENTRY_NAME_CONFLICT`. An option SHALL replace a name.

#### Scenario: The default entry

- **WHEN** an application declares `cache: { default: redis() }`
- **THEN** the connection reads `REDIS_URL`

#### Scenario: A named entry with its own variable

- **WHEN** `cache` has `live: redis()` and `LIVE_REDIS_URL` is set
- **THEN** `live` uses it

#### Scenario: A key with a hyphen

- **WHEN** `storage` has `agent-workspace: s3()`
- **THEN** the connection reads `AGENT_WORKSPACE_S3_BUCKET`, else `S3_BUCKET`, and the same for the other S3 names

#### Scenario: Two keys give one prefix

- **WHEN** `cache` has `live-feed` and `live_feed`
- **THEN** `relkit check` fails with `RELKIT_APP_ENTRY_NAME_CONFLICT` and names both keys

#### Scenario: SQLite beside Postgres

- **WHEN** `database` is `{ default: sqlite(), work: postgres() }`
- **THEN** `default` reads `DATABASE_PATH`, and `work` reads `WORK_DATABASE_URL`, else `DATABASE_URL`

#### Scenario: A MySQL entry

- **WHEN** `database` is `{ default: mysql(), reports: mysql() }`
- **THEN** `default` reads `MYSQL_URL`, and `reports` reads `REPORTS_MYSQL_URL`, else `MYSQL_URL`

#### Scenario: A MongoDB entry beside Postgres

- **WHEN** `database` is `{ default: postgres(), documents: mongo() }` and `DOCUMENTS_MONGO_URL` is unset
- **THEN** `documents` reads `MONGO_URL` and never `DATABASE_URL`

### Requirement: The database service opens from the application

A database service declared with `defineDatabase({ entities })` SHALL open its connection from the `database`
entry it selects, through `connection` or the selection rule, and the entry's function (`postgres()`,
`sqlite()`, `mysql()`, `mongo()`) SHALL decide the driver. It SHALL open lazily, never during `relkit check`,
and RelKit SHALL close it once, after admitted work drains at shutdown. `defineDatabase` SHALL have no `client`
option: a `client` SHALL be a type error that names the `database` entry.

#### Scenario: Service without a client

- **WHEN** an application has a Postgres `database` entry and `defineDatabase({ entities: { users: User } })`
- **THEN** `context.database` works and the service file holds no connection code

#### Scenario: No database is declared

- **WHEN** a database service is declared and the application has no `database`
- **THEN** `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` and names the key

#### Scenario: A client is passed

- **WHEN** a service passes `client` to `defineDatabase`
- **THEN** type-checking reports one error on that key and names the `database` entry
