## MODIFIED Requirements

### Requirement: Plan metrics are tracked

Each release SHALL publish the plan's metrics: creation success on the latest Bun, time to a first
route, time to a Railway deploy, runtimes passing the HTTP suite, reload p95, check memory, agent
eval pass rate, outside contributions and the published package count. The metrics page SHALL show
the values of the latest metrics report that CI built. A metric SHALL show "no data" only when no CI
job measured it, and SHALL then name that job.

#### Scenario: Release metrics

- **WHEN** a release is published
- **THEN** its notes link a metrics page showing each metric's current value and target, and the
  report is among the files of the release

#### Scenario: The weekly report changes a value

- **WHEN** the weekly metrics run builds a report that differs from the page's data
- **THEN** it opens or updates one pull request that changes the data file and the generated page

#### Scenario: CI measured a metric

- **WHEN** a CI job measured a metric in the runs the report reads
- **THEN** the page shows that value and not "no data"
