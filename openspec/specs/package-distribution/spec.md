# package-distribution Specification

## Purpose

Defines how RelKit is packaged and versioned for applications: one core package named `relkit`, a
`@relkit/*` scope for integrations and optional tools, and one shared release version.

## Requirements

### Requirement: Core package

The `relkit` package SHALL provide every API an application imports at run time — functions,
services, routes, events, jobs, cache, buckets, schemas, config, agent declarations and the runtime
— from its root and from focused subpaths such as `relkit/functions` and `relkit/events`.

#### Scenario: Application imports core APIs

- **WHEN** an application imports `defineFunction` and `defineService` from `relkit`
- **THEN** both resolve without installing any `@relkit/*` package

#### Scenario: Focused subpath import

- **WHEN** an application imports `defineEvent` from `relkit/events`
- **THEN** it receives the same export as the root import

### Requirement: Optional packages live under the @relkit scope

Third-party integrations and first-party tools that a production server does not need SHALL be
published under `@relkit/*`, including `@relkit/cli`, `@relkit/client`, `@relkit/testing` and
`@relkit/inspector`, and SHALL NOT be dependencies of `relkit`.

#### Scenario: Production install

- **WHEN** a production server installs only `relkit` and its selected integrations
- **THEN** the compiler, TypeScript, testing helpers, the Inspector UI and the frontend client are
  absent from the installed dependency tree

### Requirement: Command launcher

The `relkit` package SHALL provide a `relkit` command that runs the project's installed
`@relkit/cli`, and SHALL exit with a coded message naming the package to install when `@relkit/cli`
is missing.

#### Scenario: CLI not installed

- **WHEN** a developer runs `relkit dev` in a project without `@relkit/cli`
- **THEN** the command exits non-zero with a coded message that names `@relkit/cli` and how to
  install it

### Requirement: One release version

`relkit`, `create-relkit` and every `@relkit/*` package SHALL be released together with the same
version number, and the release tag SHALL match that version.

#### Scenario: Release is cut

- **WHEN** any package changes and a release is published
- **THEN** every RelKit package is published at the same new version and the Git tag names that
  version

### Requirement: Consolidated framework packages

The framework SHALL be published as `relkit`, `@relkit/cli`, `@relkit/client`, `@relkit/testing`,
`@relkit/inspector` and `create-relkit`, plus integration packages. No package SHALL exist only to
make internal workspace dependencies resolvable.

#### Scenario: Published package inventory

- **WHEN** the release manifest is generated
- **THEN** it lists only the six framework packages and integration packages, and every listed
  package has public documentation

### Requirement: No internal subpaths

Published packages SHALL NOT expose `internal` subpath exports, and public type declarations SHALL
NOT reference unpublished or internal modules.

#### Scenario: Export map inspection

- **WHEN** the packed export maps and declarations of all packages are scanned
- **THEN** no export path contains an `internal` segment and no declaration imports an internal
  module

### Requirement: Deprecated legacy package

A final `@relkit/app` release SHALL re-export `relkit` and SHALL be marked deprecated on npm with a
message that points to `relkit` and the migration guide.

#### Scenario: Existing app installs the legacy package

- **WHEN** a project installs the final `@relkit/app`
- **THEN** its imports keep working and the package manager shows the deprecation message

### Requirement: Fresh installs carry no known advisory from RelKit's pins

A project created from the current packages SHALL install without a known moderate or higher advisory that reaches it through a version RelKit pins or scaffolds.

#### Scenario: Audit of a fresh npm install

- **WHEN** `npm audit` runs in a newly created project with authentication and a database
- **THEN** no advisory is attributed to a RelKit package or to a version RelKit wrote into the manifest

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

### Requirement: Agent adapters import one subpath

The `relkit` package SHALL export `relkit/agents/adapter`, holding everything an agent integration needs
from the agents area, and no path of it SHALL contain an `internal` segment. The earlier per-file
`relkit/agents/<file>` paths that only integrations use SHALL re-export from it, SHALL be marked
deprecated, and SHALL stay in the export map for the rest of the major.

#### Scenario: An integration is built

- **WHEN** the LangChain and AI SDK integrations are built
- **THEN** each imports from `relkit/agents/adapter` and from no deprecated agents path

#### Scenario: An older integration version

- **WHEN** an integration published before this change runs against the new `relkit`
- **THEN** every path it imports resolves and behaves as before

#### Scenario: A path nothing imports

- **WHEN** an export path is imported by no generated code, no RelKit package, no integration, no
  template and no documentation page
- **THEN** it is marked deprecated in the export map's notes and listed in the upgrade guide, and it is
  not removed

### Requirement: Push adapters are optional packages

`@relkit/fcm` and `@relkit/onesignal` SHALL be published under the shared version, SHALL depend on `relkit`
only and SHALL be marked Labs. Each SHALL have the entries `.`, `./runtime` and `./client`. `firebase` SHALL be
an optional peer of `@relkit/fcm` that only `./client` imports. An application without push SHALL install
neither.

#### Scenario: A server without the browser SDK

- **WHEN** an application installs `@relkit/fcm` without `firebase` and sends a push
- **THEN** it works

### Requirement: Notification entries of relkit

`relkit` SHALL publish `relkit/notifications` and `relkit/notifications/provider`, and the built-in service
SHALL ship built inside the package.

#### Scenario: A packed install

- **WHEN** a project installs the packed `relkit` and mounts the built-in service
- **THEN** it checks, builds and starts on Bun and on Node with no other RelKit package than its stores need
