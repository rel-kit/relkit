# Spec Delta

## MODIFIED Requirements

### Requirement: Structured portable diagnostics

Compiler diagnostics SHALL include stable code, severity, message, optional project-relative location and descriptor ID, related locations, suggestion, and documentation path, and SHALL be available to terminal, JSON consumers, the inspector, the compiler API, and supported CI annotation adapters. A diagnostic of a rule that compares two values SHALL also carry the value found and the value expected as data, apart from its message, and a diagnostic that wraps another failure SHALL carry it as a cause. These fields SHALL survive a cached check and the development check worker.

#### Scenario: Duplicate ID is reported

- **WHEN** two distinct descriptors use the same stable ID within a namespace that requires uniqueness
- **THEN** `RELKIT_DUPLICATE_ID` identifies both project-relative source locations

#### Scenario: An ID outside its service

- **WHEN** a function ID does not start with the ID of its service
- **THEN** `RELKIT_ID_INVALID` carries the ID found and the prefix expected as separate fields in `relkit check --json`

#### Scenario: A cached check

- **WHEN** `relkit check` reports the same finding from its cache
- **THEN** the found and expected values are present as on the first run

## ADDED Requirements

### Requirement: A constant registered twice is a check finding

The compiler SHALL report a constant name that two descriptors register as an error that names both
source locations.

#### Scenario: Two files register one name

- **WHEN** two service files register a constant with the same name
- **THEN** `relkit check` fails with one finding that names both files and lines
