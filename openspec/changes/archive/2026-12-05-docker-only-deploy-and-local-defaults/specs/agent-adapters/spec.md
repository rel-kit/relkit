# agent-adapters Delta

## ADDED Requirements

### Requirement: What agents need is reported and documented

`relkit check` SHALL report `RELKIT_APP_STORE_REQUIRED` for an application with agents and no `cache` entry
for their state, and the adapters page SHALL state that need, the supported upstream ranges and that adapter
packages are loaded from the `@relkit` scope.

#### Scenario: Agents without a cache

- **WHEN** an application with an agent has no `cache` entry
- **THEN** `relkit check` fails with `RELKIT_APP_STORE_REQUIRED`, names the agent and says to add
  `cache: { default: redis() }`

## REMOVED Requirements

### Requirement: The limits of where agents run are reported and documented

**Reason**: The Cloudflare Workers runtime is removed, so `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` has no case.

**Migration**: Replaced by "What agents need is reported and documented".
