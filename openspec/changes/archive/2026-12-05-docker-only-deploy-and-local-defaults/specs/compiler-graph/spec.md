# compiler-graph Delta

## MODIFIED Requirements

### Requirement: Generated activation cohort is complete and deterministic

Compilation SHALL emit graph v8, manifest v8, runtime-integration plan v1, and non-secret activation metadata whose individual hashes form one composite activation fingerprint. It SHALL NOT emit a local-service plan or a deployment plan.

#### Scenario: Equivalent projects compile in different roots

- **WHEN** input order, absolute root, process identity, and time differ while authored topology is equivalent
- **THEN** graph, manifest, plan bytes, static import order, individual hashes, and activation fingerprint remain identical

#### Scenario: Previous artifact is activated

- **WHEN** runtime receives graph v7, manifest v7, or a missing required v1 plan
- **THEN** activation fails with a precise rebuild or regeneration diagnostic

#### Scenario: A build with a removed plan is activated

- **WHEN** runtime receives a build that carries a local-service plan or a deployment plan
- **THEN** activation fails with a precise rebuild diagnostic
