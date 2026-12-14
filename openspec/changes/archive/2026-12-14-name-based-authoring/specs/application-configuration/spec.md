# Spec Delta

## ADDED Requirements

### Requirement: Each check rule has one level

`defineApp` SHALL accept, under `check`, one level per rule, `"off"`, `"warn"` or `"error"`:
`deprecated`, `idFormat`, `nameCollision`, `unusedErrors`, `dependencyUnused`, `handleInHandler` and
`handleOutsideStartup`. The defaults SHALL be `"warn"`, except `unusedErrors` and `handleOutsideStartup`,
which are `"off"`, and `idFormat`, which follows `deprecated`. A level SHALL NOT change what runs. A
boolean for `unusedErrors` SHALL keep working with a deprecation warning.

#### Scenario: Strict mode finds an older form

- **WHEN** an application sets `check: { deprecated: "error" }` and one function declares
  `dependencies: { cache: { prices } }`
- **THEN** `relkit check` fails with that form's `RELKIT_DEPRECATED_*` code at that function

#### Scenario: The default

- **WHEN** an application does not set `check`
- **THEN** the same function is a warning and the check passes

#### Scenario: A dependency uses an older form

- **WHEN** a package in `node_modules` uses a deprecated form
- **THEN** no level fails the application for it

#### Scenario: A rule is turned off

- **WHEN** an application sets `check: { handleInHandler: "off" }` and a handler calls `getRelkit()`
- **THEN** `relkit check` reports nothing for that call

#### Scenario: Strict, with one stored ID kept

- **WHEN** an application sets `check: { deprecated: "error", idFormat: "warn" }` and one event keeps an
  ID a word cannot express
- **THEN** that event is a warning and every other deprecated form fails the check

#### Scenario: The earlier boolean

- **WHEN** an application keeps `check: { unusedErrors: true }`
- **THEN** it behaves as `"warn"` and `relkit check` reports a deprecation that names the level

### Requirement: Providers are grouped by category

`providers` SHALL accept the categories `ai`, `jobs` and `email`, each an object whose keys name its
entries. An adapter in a category it does not serve SHALL be a type error and SHALL fail `relkit check`
with `RELKIT_PROVIDER_CATEGORY`. An entry's key SHALL remain its stored name. The earlier flat map SHALL
keep working and SHALL be reported as `RELKIT_DEPRECATED_PROVIDER_MAP`. One `providers` object SHALL use
one form.

#### Scenario: Three categories

- **WHEN** an application declares `providers: { ai: { smart: langchainModel({ … }) }, jobs: { inngest:
  inngest() }, email: { transactional: resend(), marketing: useSend() } }`
- **THEN** it compiles, and each entry is known by its key within its category

#### Scenario: An adapter in the wrong category

- **WHEN** an application declares `providers: { email: { main: inngest() } }`
- **THEN** type-checking reports one error on that entry, and `relkit check` fails with
  `RELKIT_PROVIDER_CATEGORY` and names `jobs`

#### Scenario: The earlier flat map

- **WHEN** an application keeps `providers: { default: inngest(), email: resend() }`
- **THEN** jobs and emails use the entries they used before, and `relkit check` reports
  `RELKIT_DEPRECATED_PROVIDER_MAP` once, with the category form of the same entries

#### Scenario: The two forms together

- **WHEN** `providers` holds an adapter under one key and a category under another
- **THEN** type-checking reports an error and `relkit check` names both keys

### Requirement: Invented configuration keys are camelCase

An entry key of `database`, `cache`, `storage` or a category of `providers` SHALL be camelCase. A key
with `-`, `_` or `.` SHALL keep working as written and SHALL be reported as `RELKIT_ID_FORMAT`, at the
level of `check.idFormat`. `relkit migrate` SHALL NOT rewrite such a key, because the key is the name
its data is stored under.

#### Scenario: A hyphenated entry key

- **WHEN** an application declares `storage: { "agent-workspace": s3() }`
- **THEN** the entry works and reads `AGENT_WORKSPACE_S3_*` as before, and `relkit check` reports
  `RELKIT_ID_FORMAT` and says that objects are stored under that name

## MODIFIED Requirements

### Requirement: One selection rule

A feature SHALL use the entry its `connection` names; else the entry `default` that can serve it; else
the only entry that can. Otherwise `relkit check` SHALL fail with `RELKIT_CONNECTION_REQUIRED` and list
the names. Using the entry `default` SHALL NOT be reported. The rule SHALL be the same for `database`,
`cache`, `storage` and every category of `providers`. An agent SHALL select its model entry with
`connection` and its state store with `state`, by the same rule.

#### Scenario: A named entry

- **WHEN** `cache` has `default` and `live`, and a channel has `connection: "live"`
- **THEN** the channel uses `live` and every feature without a name uses `default`

#### Scenario: One entry

- **WHEN** `providers.email` has the one entry `transactional` and an email names no connection
- **THEN** the email is sent through `transactional` and nothing is reported

#### Scenario: The default entry

- **WHEN** `providers.email` has `default` and `marketing`, and an email names no connection
- **THEN** the email is sent through `default` and nothing is reported

#### Scenario: The default cannot serve the feature

- **WHEN** `database` is `{ default: sqlite(), work: postgres() }` and a job names no connection
- **THEN** the job uses `work`, and nothing is reported

#### Scenario: No choice is possible

- **WHEN** two entries can serve a feature, none is keyed `default` and the feature names none
- **THEN** `relkit check` fails with `RELKIT_CONNECTION_REQUIRED` and lists both names

### Requirement: Provider entries read their own names

For an option an entry of `providers` leaves out, its adapter SHALL read the name its function documents
prefixed with the entry's key in upper snake case and, when that variable is not set, the name without a
prefix. The category SHALL NOT be part of the prefix. The entry `default` SHALL read the name without a
prefix. An option SHALL replace a name. Two entries of one function without options SHALL no longer
fail `relkit check`, since each reads its own prefixed names first. Listings of the variables an application needs
SHALL name the prefixed variable.

#### Scenario: A job service keeps its names

- **WHEN** `providers` has `inngest: inngest()` and only `INNGEST_BASE_URL` is set
- **THEN** it reads `INNGEST_BASE_URL`, as before

#### Scenario: Two job services of one kind

- **WHEN** `providers` has `a: inngest()` and `b: inngest()`, both without options
- **THEN** `relkit check` passes; `a` reads `A_INNGEST_*` and `b` reads `B_INNGEST_*`, each before the
  plain names

#### Scenario: Two entries of one adapter

- **WHEN** `providers.email` has `transactional: resend()` and `marketing: resend()`, and
  `TRANSACTIONAL_RESEND_API_KEY` and `MARKETING_RESEND_API_KEY` are set
- **THEN** each entry sends with its own key

#### Scenario: An application that was not edited

- **WHEN** `providers` has `email: resend()` and only `RESEND_API_KEY` is set
- **THEN** the entry reads `RESEND_API_KEY`, as before

#### Scenario: An option names the variable

- **WHEN** an entry is `news: resend({ apiKey: envVar.secret("NEWSLETTER_KEY") })`
- **THEN** it reads `NEWSLETTER_KEY` and no prefixed variable
