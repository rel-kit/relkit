# Spec Delta

## ADDED Requirements

### Requirement: Scaffolds write names

Every `relkit add` scaffold that writes a descriptor SHALL write it as a named export under its file's
word, without an `id` and without the word for its kind, SHALL write every reference to another
descriptor as a name, and SHALL add the new descriptor to its service by name when the service uses
lists. In a service that uses maps it SHALL keep the map form. A scaffold SHALL NOT change the ID of a
descriptor that exists.

#### Scenario: An event

- **WHEN** `relkit add event order-created --service orders` runs
- **THEN** `events/order-created.event.ts` exports `orderCreated` with no `id`, and its name is
  `orders.orderCreated`

#### Scenario: A function with a cache

- **WHEN** a scaffold writes a function that uses an existing cache
- **THEN** the function declares `cache: ["orders.prices"]` and imports no descriptor

#### Scenario: A service that still uses maps

- **WHEN** a function is added to a service declared with maps
- **THEN** the service keeps its maps, gains the member as before, and `relkit check` passes

### Requirement: A descriptor can be renamed with its references

`relkit rename <kind> <old> <new>` SHALL preview, and with `--write` apply, a rename of one descriptor of
that kind: its file or its `id`, its export, and every reference to its name in the application. It
SHALL refuse a new name that exists or that belongs to another service, and SHALL leave the project
unchanged when any edit fails.

#### Scenario: A function is renamed

- **WHEN** `relkit rename function orders.getOrder orders.fetchOrder --write` runs
- **THEN** the file is `fetch-order.function.ts`, it exports `fetchOrder`, every reference names
  `orders.fetchOrder`, and `relkit check` passes

#### Scenario: Preview

- **WHEN** the command runs without `--write`
- **THEN** it lists the file move and every edit with file and line, and changes nothing

#### Scenario: The new name is taken

- **WHEN** the new name is the name of another descriptor of that kind
- **THEN** the command exits non-zero and names the other descriptor

#### Scenario: Two kinds share a name

- **WHEN** a task and a job are both named `orders.exportOrders` and the command names `task`
- **THEN** only the task and the references to it as a task change

### Requirement: Renaming a durable identity needs consent

When a rename would change a stored ID that data or routing is keyed by (a task, a job, an event, a
cache, a bucket, a channel or a declared error), `relkit rename` SHALL say what is keyed by it and SHALL
apply the rename only with `--accept-identity-change`.

#### Scenario: A task without the flag

- **WHEN** `relkit rename task orders.exportOrders orders.exportAllOrders --write` runs
- **THEN** nothing changes, and the output says that runs, schedules and deduplication are keyed by the
  task's ID and names the flag

#### Scenario: With the flag

- **WHEN** the same command runs with `--accept-identity-change`
- **THEN** the rename is applied and the output repeats what no longer routes to the task

### Requirement: Every deprecated form has a migration

For each authoring form this change deprecates, `relkit migrate` SHALL have a rule that rewrites it to
its replacement, and the upgrade guide SHALL have the section the rule links. What a rule cannot rewrite
SHALL be listed with file and line, and that file SHALL be left as it was.

#### Scenario: The commerce example

- **WHEN** `relkit migrate --write` runs on the commerce example as it was before this change
- **THEN** every descriptor is a named export, every service is in the name form, and `relkit check`
  passes with `check: { deprecated: "error", idFormat: "warn" }`

#### Scenario: A flat provider map

- **WHEN** `relkit migrate --write` runs on an application with `providers: { default: inngest(),
  email: resend() }`
- **THEN** each entry is under the category of its adapter, every feature uses the entry it used
  before, and `relkit check` reports no `RELKIT_DEPRECATED_PROVIDER_MAP`

#### Scenario: An agent's model

- **WHEN** one agent declares `model: "default"` and another `model: "default:gpt-5-mini"`
- **THEN** the rule writes `connection: "default"` for the first and
  `connection: "default", model: "gpt-5-mini"` for the second, and each runs on the same entry and
  model

#### Scenario: A reference the rule cannot follow

- **WHEN** a dependency is passed through a variable the rule cannot resolve
- **THEN** the file and line are listed and the file is left as it was

### Requirement: A migration keeps durable identities

A `relkit migrate` rewrite SHALL NOT change the stored ID of a task, job, event, event function, cache,
bucket, channel, error, agent or tool, nor a route ID, a client path, a job's name or an error's public
code; where the name form would change one, the rule SHALL keep its dotted `id` and list it, unless
`--accept-identity-change` is given. The stored ID of any other kind SHALL change only in spelling, to
its name, and the preview SHALL list each change.

#### Scenario: A function moves to its name

- **WHEN** the rule moves the service of `create-order.function.ts`, stored as `orders.create-order`, to
  the name form
- **THEN** the function is stored as `orders.createOrder`, the preview lists the change, and its route
  IDs and client path are the same

#### Scenario: A cache with two words keeps its ID

- **WHEN** the same service has a cache with `id: "orders.rate-limits"`
- **THEN** the rule leaves that `id` and lists it with what is keyed by it

#### Scenario: The developer accepts the change

- **WHEN** `relkit migrate --write --accept-identity-change` runs on that service
- **THEN** the cache is written as `id: "rateLimits"`, stored as `orders.rateLimits`, and the output
  says its earlier entries are no longer reached

#### Scenario: A member key that named the function

- **WHEN** a service exposed an ID-less function under the key `fetchOrder` from `get-order.function.ts`
- **THEN** the rule writes `id: "fetchOrder"` and exports it as `fetchOrder`, so its client path is the
  one it had

#### Scenario: A file word that is not the ID

- **WHEN** `tasks/cleanup-orders.task.ts` declares `id: "orders.cleanup"`
- **THEN** the rule writes `id: "cleanup"` and exports `cleanup`, and the task's runs and schedules keep
  their routing

### Requirement: A migration keeps configuration identities

A `relkit migrate` rewrite SHALL NOT change an entry key of `database`, `cache`, `storage` or
`providers`, a schedule ID, or the entry a feature resolves to. It SHALL change a channel event key only
with `--accept-identity-change`.

#### Scenario: A hyphenated entry key

- **WHEN** `relkit migrate --write` runs on an application with `storage: { "agent-workspace": s3() }`
- **THEN** the key is left as written and listed with what is stored under it

#### Scenario: Providers move into categories

- **WHEN** the rule moves `providers: { default: inngest(), email: resend() }` into categories
- **THEN** the result is `providers: { jobs: { default: inngest() }, email: { email: resend() } }`, and
  every job, agent and email uses the entry it used before
