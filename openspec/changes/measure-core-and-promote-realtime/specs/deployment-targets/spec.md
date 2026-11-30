## MODIFIED Requirements

### Requirement: Railway target

The Railway target SHALL deploy the container image with Railway Postgres as the durable backend, and
a newcomer SHALL be able to deploy the `api` template by following the guide in 15 minutes or less.
The Railway target SHALL be Core.

#### Scenario: Newcomer deploy

- **WHEN** a newcomer follows the Railway guide after running `create-relkit`
- **THEN** the app is reachable over HTTPS, and jobs, events and schedules work across a restart and
  with two instances

#### Scenario: The guide and the test agree

- **WHEN** the newcomer deploy test runs
- **THEN** it runs the commands the guide gives, on the Bun image and on the Node image

### Requirement: Vercel target

The Vercel target SHALL deploy the Node production server as functions, run schedules through Vercel
Cron, use an external durable backend for jobs and events, and require an external provider for
WebSocket realtime. The Vercel target SHALL stay Labs while its newcomer deploy test fails some
runs with a startup failure; it moves to Core after three passing runs once that failure is
explained and fixed.

#### Scenario: Scheduled job on Vercel

- **WHEN** a schedule is due on a Vercel deployment
- **THEN** Vercel Cron triggers it once and the run is recorded in the durable backend

#### Scenario: Newcomer deploy on Vercel

- **WHEN** the Vercel newcomer deploy test runs
- **THEN** it follows the commands of the Vercel guide, the deployed app answers over HTTPS, and the
  test deletes the project and the database it created

#### Scenario: The deployment does not start on Vercel

- **WHEN** the deployed function answers `/healthz` with a startup failure until the test gives up
- **THEN** the test prints what `/healthz` last answered and the first `RELKIT_*` line of the
  function's runtime logs, and still deletes the project and the database

### Requirement: Target order and maturity

Railway SHALL ship first, Vercel after Node support, and Cloudflare after the Workers adapter. A
target SHALL be Labs until its newcomer deploy test has passed three runs, and while the runtime or a
package it deploys is Labs. The newcomer deploy test of every target SHALL run on a schedule against `main`,
and a failed scheduled run SHALL open or update an issue that names the failing step.

#### Scenario: Target before its test passes

- **WHEN** a target's newcomer deploy test is not yet passing
- **THEN** its docs page carries the Labs badge

#### Scenario: Cloudflare passes its test

- **WHEN** the Cloudflare newcomer deploy test passes while the Workers runtime is Labs
- **THEN** the Cloudflare target stays Labs and the runs are recorded

#### Scenario: A target stops deploying

- **WHEN** the scheduled newcomer deploy test of a target fails
- **THEN** an issue names the target, the image and the first `RELKIT_*` error line, and the test's
  cloud project is deleted

#### Scenario: A run is cancelled

- **WHEN** a newcomer deploy test is cancelled before it deletes its cloud project
- **THEN** the next run deletes that project before it creates its own
