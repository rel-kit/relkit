## ADDED Requirements

### Requirement: Notifications are discovered and drawn

A `defineNotification` call SHALL be discovered by call and suffix (`*.notification.ts` in `notifications/`),
named `<service>.<word>`, registered in the context registry and bound by the manifest. The graph SHALL hold
a node per notification with its channels, its preference and whether it is a broadcast, an edge from each
descriptor that sends it, and an edge to the `push` entry it uses.

#### Scenario: Who sends this

- **WHEN** a function and an event function list one notification
- **THEN** its node has an edge from each

#### Scenario: A folder inside a service of the same name

- **WHEN** a service named `notifications` has `notifications/welcome.notification.ts`
- **THEN** the notification is `notifications.welcome`

### Requirement: The built-in service compiles like an import

The compiler SHALL find `defineNotificationsService` where it finds `importService`, and its members SHALL be
graph nodes marked as built in. An application without notifications SHALL compile to the same output as
before and do no added work.

#### Scenario: The members are in the graph

- **WHEN** an application mounts the service as `notifications`
- **THEN** the graph has `notifications.listInbox` and its entities, marked as built in, and the client
  contract has the functions the application's routes name

#### Scenario: An unchanged application

- **WHEN** an application without notifications is checked
- **THEN** its graph and manifest do not change
