# tools-agents Delta

## MODIFIED Requirements

### Requirement: Model integrations use provider profiles

Models SHALL be named entries of `providers`; agent model selectors SHALL choose an entry while credentials, runtime instances, and provider internals remain outside descriptors and browser artifacts.

#### Scenario: Agent omits a model profile

- **WHEN** exactly one model profile exists or one is keyed `default`
- **THEN** runtime resolves and lazily activates that native model profile

#### Scenario: Multiple model profiles are ambiguous

- **WHEN** an agent omits selection and no default resolves among multiple profiles
- **THEN** compilation fails before any model integration is activated
