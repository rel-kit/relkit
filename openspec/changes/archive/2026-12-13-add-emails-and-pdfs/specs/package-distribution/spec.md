## ADDED Requirements

### Requirement: Email adapters are optional packages

The email adapters SHALL be published as `@relkit/resend`, `@relkit/usesend` and `@relkit/ses`, on the
shared release version. Each SHALL depend only on `relkit`, SHALL publish a main entry that is data at
authoring time and a separate `./runtime` entry for its executable code, and SHALL NOT be a dependency of
`relkit`. The local outbox SHALL be part of `relkit` and need no package.

#### Scenario: An application that uses Resend

- **WHEN** an application installs `relkit` and `@relkit/resend`
- **THEN** neither `@relkit/usesend`, `@relkit/ses` nor a provider SDK is in its dependency tree

#### Scenario: An application that uses Amazon SES

- **WHEN** an application installs `relkit` and `@relkit/ses`
- **THEN** no AWS SDK package is in its dependency tree

#### Scenario: One release version

- **WHEN** a release is published
- **THEN** the three adapters carry the same version as `relkit`

### Requirement: Email and PDF entries and their engines

`relkit` SHALL publish the entries `relkit/emails`, `relkit/emails/provider` and `relkit/pdfs`. `react`,
`react-email` and `takumi-pdf` SHALL be optional peer dependencies of `relkit`, `react` and `react-dom` at
`^18 || ^19`, `react-email` at `^6.11.20` and `takumi-pdf` at exactly `0.22.2`, and none SHALL be a dependency. Importing any other entry of `relkit`, `relkit/emails/provider`
included, SHALL NOT load them.

#### Scenario: A production install without emails or PDFs

- **WHEN** a production server installs only `relkit` and uses neither feature
- **THEN** `react`, `react-email` and `takumi-pdf` are absent from the installed dependency tree, and no
  package manager reports a missing peer

#### Scenario: Core stays free of React

- **WHEN** an application imports `relkit/functions` and `relkit/config`
- **THEN** no module of `react` is loaded
