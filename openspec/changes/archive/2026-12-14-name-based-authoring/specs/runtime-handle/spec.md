# Spec Delta

## ADDED Requirements

### Requirement: Every kind is nested by service on the handle

The handle SHALL expose caches, buckets, channels and agents nested by service and name,
as it exposes functions, events, tasks and jobs: `relkit.<kind>.<service>.<name>`. The string-keyed form
by stored ID SHALL keep working and SHALL be marked deprecated in its type.

#### Scenario: A cache

- **WHEN** a script reads `relkit.cache.orders.prices.get({ sku })`
- **THEN** it reads the cache whose stored ID is `orders.prices`

#### Scenario: An agent with a kebab-case ID

- **WHEN** an agent's stored ID is `orders.order-support`
- **THEN** it is called as `relkit.agents.orders.orderSupport(input)`

#### Scenario: The earlier key

- **WHEN** code reads `relkit.cache["orders.prices"]`
- **THEN** it works, and an editor shows the access as deprecated with the nested form named
