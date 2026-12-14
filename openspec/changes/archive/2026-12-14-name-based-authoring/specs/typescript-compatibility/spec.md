# Spec Delta

## ADDED Requirements

### Requirement: The editor plugin follows names

The `@relkit/cli/editor` TypeScript plugin SHALL offer go-to-definition from a descriptor's name,
wherever a name is accepted, to the file that defines that descriptor.

#### Scenario: Go to a dependency

- **WHEN** a developer asks for the definition of `"orders.prices"` in `cache: ["orders.prices"]`
- **THEN** the editor opens `src/services/orders/cache/prices.cache.ts`

#### Scenario: Go to a route target

- **WHEN** a developer asks for the definition of `"orders.getOrder"` in a route map
- **THEN** the editor opens that function's file

### Requirement: The editor plugin renames names

The plugin SHALL offer a rename on a descriptor's name that makes the edits `relkit rename` makes, and
SHALL update references when a descriptor file is renamed in the editor. For a kind with a durable
identity it SHALL refuse the rename and name the command and its flag.

#### Scenario: Rename a function

- **WHEN** a developer renames `"orders.getOrder"` to `"orders.fetchOrder"` in one reference
- **THEN** the function's file or `id` and every other reference change with it

#### Scenario: A file is renamed

- **WHEN** `get-order.function.ts`, which has no `id`, is renamed to `fetch-order.function.ts` in the
  editor
- **THEN** every reference to `orders.getOrder` becomes `orders.fetchOrder`

#### Scenario: Rename a task

- **WHEN** a developer asks to rename a task's name
- **THEN** the editor refuses and says to use `relkit rename` with `--accept-identity-change`

### Requirement: Name errors do not need the plugin

A name that does not exist, or is of the wrong kind, SHALL be a type error from the project's compiler
with no plugin loaded. When the generated registry is older than a descriptor file, the plugin SHALL
show a note on the unknown name that says to run `relkit check` or `relkit dev`.

#### Scenario: Plain compiler

- **WHEN** `tsc` runs on a project with a misspelled name and no editor
- **THEN** it reports the error at the string

#### Scenario: A file added while nothing runs

- **WHEN** a descriptor file is added with no `relkit dev` running and its name is used
- **THEN** the editor's note on that name says the registry is out of date and names the two commands
