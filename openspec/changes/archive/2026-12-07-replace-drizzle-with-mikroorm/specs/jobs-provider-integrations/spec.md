# jobs-provider-integrations Delta

## ADDED Requirements

### Requirement: RelKit makes the run id of a triggered job

`trigger` SHALL return a run id that RelKit makes, a UUIDv7, before anything is sent. An integration that sends
to a job service SHALL pass that id as the service's idempotency or dedupe key, and reading a run by that id
SHALL find it. A send held for a database commit SHALL be at most once.

#### Scenario: A Trigger.dev job

- **WHEN** a handler triggers a Trigger.dev job and commits
- **THEN** the run is created with the returned id as its idempotency key, and `runs get` with that id finds it

#### Scenario: The same id is sent twice

- **WHEN** an integration sends the same run id to its service twice
- **THEN** the service creates one run for that id
