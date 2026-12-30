# Spec Delta

## MODIFIED Requirements

### Requirement: Add results and failures are stable

An add operation SHALL return created files, updated files, installed packages, structured warnings, verification status, and exact next steps. JSON mode SHALL emit exactly one result or failure object on stdout with prompts, color, progress, notes, and spinners disabled. Usage and ambiguity failures SHALL exit 2, operational failures SHALL exit 1, and interrupt cancellation SHALL exit 130 with stable failure codes for usage, invalid project, collision, unsupported source shape, installation, validation, and cancellation. A failed project check SHALL be read as data, not from printed text, and its failure SHALL name what was being added as the user typed it, say that nothing was changed only when that is true, and list each finding with whether its file was written by the command. A failure that is not a check finding SHALL keep its own code.

#### Scenario: JSON add succeeds

- **WHEN** an add command is run with `--json`
- **THEN** stdout contains one parseable result object and all human progress is suppressed or sent outside stdout

#### Scenario: Canonical source cannot be edited safely

- **WHEN** a required service, application, or environment object uses an ambiguous dynamic, spread, or computed shape
- **THEN** the operation reports `unsupported-source-shape` and performs no writes

#### Scenario: The scaffold fails its own check

- **WHEN** `relkit add service pub_settings` writes a function whose ID fails the project check
- **THEN** the failure names `pub_settings`, says in a terminal that nothing was changed, shows the ID found beside the one expected, marks the file as generated and rolled back, and says where to report it

#### Scenario: The project already had an error

- **WHEN** an add command runs in a project whose own file fails the check
- **THEN** the failure lists that finding with its own fix and docs link, and does not report a RelKit bug

#### Scenario: A step is left pending

- **WHEN** an add command leaves only stale auth entities or a pending migration for the user to run
- **THEN** the files are kept and the pending step is reported, not a failed check

#### Scenario: The project CLI is older

- **WHEN** the nested check is answered by an older CLI or prints no result
- **THEN** the failure still names what was being added and shows the check's output, and nothing is kept half written
