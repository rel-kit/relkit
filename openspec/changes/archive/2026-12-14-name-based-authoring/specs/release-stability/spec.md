# Spec Delta

## ADDED Requirements

### Requirement: Authoring forms deprecated in 1.x stay for the major

An authoring form that a 1.x release deprecates in favour of a name-based form SHALL keep working, with
its coded warning, in every later 1.x release, and SHALL be removed only in a major release. A release
SHALL NOT turn such a warning into an error by default.

#### Scenario: A later minor

- **WHEN** an application written for 1.2 is upgraded to any later 1.x without edits
- **THEN** it type-checks, `relkit check` exits zero, and it runs as before

#### Scenario: The stored identities of an unchanged application

- **WHEN** that application is checked before and after the upgrade
- **THEN** its stored IDs, route IDs, client paths, job names and durable IDs, error codes and OpenAPI
  document are the same

#### Scenario: Deprecations are counted

- **WHEN** `relkit check` runs on that application
- **THEN** each deprecated form is reported once per place it is used, with its code, replacement and a
  link to its section of the upgrade guide
