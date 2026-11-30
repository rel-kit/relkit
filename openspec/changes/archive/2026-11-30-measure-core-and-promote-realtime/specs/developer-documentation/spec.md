## MODIFIED Requirements

### Requirement: Labs badges

Every docs page for a Labs feature SHALL show a Labs badge on the page and in the sidebar. A page for
a Core feature SHALL show none.

#### Scenario: AWS hosting guide

- **WHEN** the AWS hosting guide renders
- **THEN** it shows the Labs badge on the page and in the sidebar

#### Scenario: Realtime guide

- **WHEN** the realtime guide renders
- **THEN** it shows no Labs badge on the page or in the sidebar

## ADDED Requirements

### Requirement: The roadmap states what shipped

The roadmap page SHALL list as planned only work that has not shipped, and SHALL give each listed
area the tier the maturity table gives it.

#### Scenario: A planned item ships

- **WHEN** a release ships an item the roadmap lists as planned
- **THEN** the item leaves the planned list in the same release
