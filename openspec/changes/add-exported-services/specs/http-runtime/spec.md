# Spec Delta

## ADDED Requirements

### Requirement: A service's middleware runs only where a file mounts it

Middleware a service owns SHALL run only where a middleware file mounts it by name with
`defineMiddleware(path, "<service>.<word>")`, under the existing path grammar, order and route
relationships. Middleware of an import SHALL run with the import's names, variables and props.

#### Scenario: Analytics on every route

- **WHEN** the import `analytics` has the middleware `track` and
  `src/routes/middleware/analytics-track.middleware.ts` has `defineMiddleware("*", "analytics.track")`
- **THEN** it runs for every route, and its call to `posthog.capture` reaches the import's `capture`

#### Scenario: Not mounted

- **WHEN** no middleware file names `analytics.track`
- **THEN** it runs for no request and `relkit check` reports nothing about it

#### Scenario: Mounted twice

- **WHEN** two middleware files mount `analytics.track` at `/api/*` and at `*`
- **THEN** each mount is ordinary middleware with its own ID and a request to `/api/orders` runs it
  twice

### Requirement: An import is served by the application's route files

An imported service SHALL be served over HTTP only by route files of the application that name its
functions. They SHALL be ordinary routes: named from their path, listed in the OpenAPI document and
the Inspector, matched by path-scoped middleware and covered by the existing route collision check.

#### Scenario: A webhook route

- **WHEN** `src/routes/payments/webhook/route.ts` has `defineRoutes({ POST: "payments.handleWebhook" })`
- **THEN** the server answers `POST /payments/webhook` with the import's function

#### Scenario: Nothing names the import

- **WHEN** no route file names a function of `payments`
- **THEN** the server answers no request with it
