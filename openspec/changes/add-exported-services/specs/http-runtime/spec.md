# Spec Delta

## ADDED Requirements

### Requirement: Routes of an imported service are served under its base path

The route files of an imported service SHALL be served under the `basePath` its import gives, else the
base path of the export. They SHALL be ordinary routes: named from their final path, listed in the
OpenAPI document and the Inspector, matched by the application's path-scoped middleware, and subject to
the route collision check.

#### Scenario: The import changes the base path

- **WHEN** the export's base path is `/moyasar`, it has `routes/webhook/route.ts` with `POST`, and the
  import `payments` sets `basePath: "/payments"`
- **THEN** the server answers `POST /payments/webhook` and does not answer `POST /moyasar/webhook`

#### Scenario: A path the application already serves

- **WHEN** the application has `src/routes/payments/webhook/route.ts` with `POST` and an import serves
  the same method and path
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONFLICT` and suggests `basePath` or
  `mount: false`

#### Scenario: Middleware on the path

- **WHEN** the application has middleware scoped to `/payments`
- **THEN** it runs for the import's routes under `/payments`

### Requirement: An import can leave mounting to the application

With `mount: false` no route of the import SHALL be served automatically, and the import's `handler`
SHALL serve them wherever the application places it in a route file with `ALL`.

#### Scenario: A custom mount

- **WHEN** an import sets `mount: false` and `src/routes/pay/[...path]/route.ts` has
  `defineRoutes({ ALL: { handler: payments.handler } })`
- **THEN** `POST /pay/webhook` reaches the import's webhook route and no other path does

#### Scenario: Nothing mounts the handler

- **WHEN** an import with routes sets `mount: false` and no route file uses its `handler`
- **THEN** the server answers none of the import's routes and `relkit check` warns that they are not
  served
