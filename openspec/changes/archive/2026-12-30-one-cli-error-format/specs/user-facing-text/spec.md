# Spec Delta

## MODIFIED Requirements

### Requirement: Actionable messages

Every user-facing error or warning SHALL state what happened and what to do next, and SHALL include a
stable `RELKIT_*` code and a link to that code's docs page. It SHALL follow the one shape of the
`error-presentation` capability: the value found beside the value expected when a rule compares two,
the location, whose file it is, one fix and one docs link. The fix SHALL be a command or an edit that
works for the case at hand.

#### Scenario: Untested runtime warning

- **WHEN** `create-relkit` runs on an untested Bun version
- **THEN** it prints a warning with a code, the next step and a docs link, and continues

#### Scenario: A fix that does not apply

- **WHEN** a failure's catalog fix names the commands it applies to and the failure comes from another command
- **THEN** that fix is not printed, and the fix of the cause is printed in its place
