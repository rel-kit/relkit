## MODIFIED Requirements

### Requirement: Published 1.0 criteria

The docs SHALL publish a versioning and upgrades page with the stability policy, the 1.0 criteria and
a 1.0 target date. For each criterion the page SHALL show its current value, the host and date of the
measurement, and whether it is met, generated from the reports CI and the reference machine produce.

#### Scenario: Developer evaluates stability

- **WHEN** a developer opens the versioning page
- **THEN** it states what semver covers, the deprecation window, how migrations work, the 1.0
  criteria and the target date

#### Scenario: A criterion is not met

- **WHEN** the latest report shows a criterion over its limit
- **THEN** the versioning page shows the criterion as not met, with the measured value and the host

#### Scenario: A criterion has no measurement

- **WHEN** no report holds a value for a criterion
- **THEN** the page shows "no data" for it and names the job that measures it
