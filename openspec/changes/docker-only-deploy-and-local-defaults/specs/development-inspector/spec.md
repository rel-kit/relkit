# development-inspector Delta

## MODIFIED Requirements

### Requirement: Inspector presents integration topology safely

Inspector SHALL show each logical resource, capability, entry, adapter, declared features, required binding value names, and selected integration package/version without displaying resolved values, credentials, implementation objects, or arbitrary module paths.

#### Scenario: Mixed cache topology is inspected

- **WHEN** an application has two `cache` entries, one serving a cache and the other a channel and agent state
- **THEN** each feature shows the entry it uses, and no view shows a resolved URL or credential

### Requirement: Inspector verifies activation cohorts

Generation state and readiness APIs SHALL report the composite activation fingerprint, and the supervisor SHALL refuse a candidate whose graph, manifest, runtime-integration, or override identity differs from the expected cohort.

#### Scenario: Candidate has stale local overrides

- **WHEN** readiness reports an override generation from another graph
- **THEN** activation fails safely and Inspector identifies the mismatched cohort member
