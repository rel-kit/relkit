## ADDED Requirements

### Requirement: A channel hook can wait

`useChannel` SHALL accept `enabled`, true by default. While it is false the hook SHALL open no subscription,
and turning it false SHALL close the one it has.

#### Scenario: A parameter that is not known yet

- **WHEN** a component calls `useChannel` with `enabled: userId !== undefined` before it knows the user
- **THEN** no subscription is opened until it does
