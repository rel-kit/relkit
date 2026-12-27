## MODIFIED Requirements

### Requirement: Stable provider contract

The provider contract that the kit documents SHALL be Core and SHALL follow the stability policy.

#### Scenario: Provider contract change after 1.0

- **WHEN** the provider contract changes incompatibly in 1.x
- **THEN** the change ships in a minor or major release with an upgrade guide section, and with a migration
  when provider code has to change
