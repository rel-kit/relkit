## ADDED Requirements

### Requirement: A channel hook can wait

`useChannel` SHALL accept `enabled`, true by default. While it is false the hook SHALL open no subscription,
and turning it false SHALL close the one it has.

#### Scenario: A parameter that is not known yet

- **WHEN** a component calls `useChannel` with `enabled: userId !== undefined` before it knows the user
- **THEN** no subscription is opened until it does

### Requirement: Other partitions do not expire a checkpoint

A provider SHALL answer `expired` for a checkpoint only when an event of that partition after it is gone. An
event of another partition SHALL NOT change what a subscriber of an empty partition receives.

#### Scenario: A quiet partition

- **WHEN** a client subscribes to a partition without events, another partition receives one, and then its own
  partition receives its first
- **THEN** the client receives that event and no gap
