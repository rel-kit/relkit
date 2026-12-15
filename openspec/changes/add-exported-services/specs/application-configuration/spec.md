# Spec Delta

## MODIFIED Requirements

### Requirement: One selection rule

A feature SHALL use the entry its `connection` names; else the entry `default` that can serve it; else
the only entry that can. Otherwise `relkit check` SHALL fail with `RELKIT_CONNECTION_REQUIRED` and list
the names. Using the entry `default` SHALL NOT be reported. The rule SHALL be the same for `database`,
`cache`, `storage` and every category of `providers`. An agent SHALL select its model entry with
`connection` and its state store with `state`, by the same rule. A feature of an imported service SHALL
use the entry its import names for that kind, or for the feature's logical label, before any other
step of the rule.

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

#### Scenario: An import names its cache

- **WHEN** `cache` has `default` and `requests`, and the import `payments` has `cache: "requests"`
- **THEN** every cache of `payments` uses `requests` and the application's own caches use `default`

#### Scenario: An import names nothing

- **WHEN** `cache` has `default` and `requests`, and the import `payments` has no `cache` key
- **THEN** every cache of `payments` uses `default` and nothing is reported

#### Scenario: An import maps labels

- **WHEN** the export's caches carry the labels `idempotency` and `rates`, and the import has
  `cache: { idempotency: "requests", rates: "timeline" }`
- **THEN** each cache of the import uses the entry its label maps to
