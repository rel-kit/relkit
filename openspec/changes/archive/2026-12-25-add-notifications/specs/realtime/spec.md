## ADDED Requirements

### Requirement: A channel hook can wait

`useChannel` SHALL accept `enabled`, true by default. While it is false the hook SHALL open no subscription,
and turning it false SHALL close the one it has.

#### Scenario: A parameter that is not known yet

- **WHEN** a component calls `useChannel` with `enabled: userId !== undefined` before it knows the user
- **THEN** no subscription is opened until it does

### Requirement: Only partitions in use take capacity

A provider SHALL count a partition towards `maxPartitions` only while it holds an unexpired event or a live
lease. An append SHALL remove expired partitions in bounded work. A provider SHALL still refuse a new
partition when that many are in use.

#### Scenario: Many partitions that were used once

- **WHEN** `maxPartitions` partitions each had one event, all expired, and an event is appended to a new one
- **THEN** the event is accepted

#### Scenario: A real overload

- **WHEN** `maxPartitions` partitions hold unexpired events and an event is appended to a new one
- **THEN** it is refused as overloaded

#### Scenario: A checkpoint of a removed partition

- **WHEN** a client resumes from a checkpoint older than the last event of a partition that was removed
- **THEN** the provider answers a gap, and not that nothing happened

### Requirement: Other partitions do not expire a checkpoint

A provider SHALL answer `expired` for a checkpoint only when an event of that partition after it is gone, or
when the partition itself was removed because all its events had expired. An event of another partition SHALL
NOT change what a subscriber of an empty partition receives.

#### Scenario: A quiet partition

- **WHEN** a client subscribes to a partition without events, another partition receives one, and then its own
  partition receives its first
- **THEN** the client receives that event and no gap
