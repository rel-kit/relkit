# realtime Delta

## ADDED Requirements

### Requirement: Realtime is Core on the Redis provider

Channels, publication, access, replay, presence, the React hooks and the Redis provider SHALL be Core. The exports of `relkit/realtime` SHALL be the ones an application or a provider package uses.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `realtime` area of `relkit` is Core, none of its source files carries `@experimental`, and its guides carry no Labs badge

## MODIFIED Requirements

### Requirement: Providers pass one conformance suite

Every realtime provider SHALL pass the realtime conformance suite published in `@relkit/testing`. Each provider SHALL expose an epoch that changes when its retained state is lost or replaced. With a provider shared between instances, an event appended through one instance SHALL reach the subscribers of every instance.

#### Scenario: Two instances on Redis

- **WHEN** two instances of an application use one `cache` entry and one of them appends an event
- **THEN** a subscriber connected to the other instance receives it

#### Scenario: Conformance run

- **WHEN** the conformance suite runs against the local provider and the Redis provider
- **THEN** every case passes on Bun, Node 22 and Node 24

## REMOVED Requirements

### Requirement: Realtime is Core on the local and Redis providers

**Reason**: An application cannot select a local provider, and the Durable Object provider is removed.

**Migration**: Declare a `cache` entry.

### Requirement: A deploy target that cannot keep a subscription says so

**Reason**: The targets are removed.

**Migration**: See the host needs in the deployment guide.
