# compiler-graph Delta

## ADDED Requirements

### Requirement: Entities, views and databases are graph nodes

The graph SHALL contain a node for each database service, entity and view, with edges from a function to each
database it declares, from an entity to its database, and from a view to the entities it reads. A database
node SHALL carry the driver and the name of its `database` entry, and no connection value.

#### Scenario: A function declares a database

- **WHEN** a function declares `dependencies: { databases: { main } }`
- **THEN** the graph has an edge from the function to the `main` database node

#### Scenario: An entity is registered

- **WHEN** a database service registers `users: User`
- **THEN** the graph has a `User` entity node with its field names, relations and extension method names, and
  an edge to that database

## MODIFIED Requirements

### Requirement: Domain ownership and exposure are canonical graph data

Every domain-owned graph node SHALL carry its domain ID, functions/events/errors SHALL declare public or internal exposure, and service nodes SHALL contain serializable public membership and optional database or Better Auth capability metadata.

#### Scenario: Graph is serialized

- **WHEN** a compiled application graph is encoded as JSON
- **THEN** it contains no live clients, handlers, callbacks, credentials, ORM sessions or entity instances, or filesystem-root-dependent identities
