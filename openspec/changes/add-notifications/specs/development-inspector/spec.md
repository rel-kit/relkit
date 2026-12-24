## MODIFIED Requirements

### Requirement: Complete inspector navigation

The inspector SHALL provide overview, graph, routes, middleware, functions, jobs, events/listeners, buckets, cache, emails, PDFs, notifications, tools, agents, requests, logs, traces, environment metadata, diagnostics, and API reference list/detail destinations. Emails, PDFs and Notifications SHALL be entries under Runtime.

#### Scenario: Full fixture is inspected

- **WHEN** the deterministic commerce example is active
- **THEN** every required navigation destination renders its matching graph/API data, the active graph hash is visible, and the API reference represents the same generation

#### Scenario: Emails and PDFs are listed from the graph

- **WHEN** the commerce example defines the email `orders.receipt` and the PDF `orders.invoice`
- **THEN** the Emails page lists `orders.receipt`, the PDFs page lists `orders.invoice`, and each row opens a
  detail page with an input pane, a preview pane and actions

## ADDED Requirements

### Requirement: Notifications page

The Inspector SHALL list the application's notifications with their channels and preference, and SHALL mark a
broadcast. A notification's page SHALL preview each channel from an example or a form, offer a test send
unless it is a broadcast, and show the local outbox and the latest deliveries with kind, state, attempts and
last error. It SHALL NOT show a device address.

#### Scenario: A broadcast

- **WHEN** a developer opens a notification with `broadcast: true`
- **THEN** the page previews its push and offers no test send

#### Scenario: A preview

- **WHEN** a developer picks the example `dhl` of `orders.orderShipped`
- **THEN** the page shows the inbox row and the push it would produce, and nothing is stored

#### Scenario: Nothing yet

- **WHEN** the application has no notification
- **THEN** the page says so and names the command that adds one

### Requirement: Notification bridge actions

The action vocabulary SHALL gain `notification.preview` and `notification.send`. `notification.send` SHALL
take a user ID and an input, SHALL be refused without a confirmation, and SHALL be refused for a broadcast.
Both SHALL validate the input and appear in the action history.

#### Scenario: A test send of a broadcast

- **WHEN** a client sends `notification.send` for a notification with `broadcast: true`
- **THEN** the bridge refuses it with a code and no provider is called

#### Scenario: An unconfirmed send

- **WHEN** a client sends `notification.send` without a confirmation
- **THEN** the bridge refuses it with a code and nothing is stored

#### Scenario: A confirmed send

- **WHEN** a developer confirms a test send to a user
- **THEN** it follows the same path as a handler's send, with that user's preferences
