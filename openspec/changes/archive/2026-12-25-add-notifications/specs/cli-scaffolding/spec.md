## MODIFIED Requirements

### Requirement: Complete add command surface

The CLI SHALL expose add commands for service, function, error, event, event-function, job, cache, bucket, tool, prompt, agent, constants, route, middleware, transform, database, auth, email, pdf, pdf-block, and notification. Each command SHALL accept its documented headless flags, prompt for unresolved choices interactively, normalize friendly names with a preview, and generate compile-ready source following current authoring conventions.

#### Scenario: Friendly artifact name is entered

- **WHEN** a user enters `Send Receipt` for a function
- **THEN** the preview and plan identify `send-receipt.function.ts`, `sendReceipt`, and its domain-qualified stable identity before any write

#### Scenario: Internal service member is requested

- **WHEN** `add function` or `add event` receives `--internal`
- **THEN** the descriptor is created in the selected domain but omitted from `defineService`

#### Scenario: Route path is added

- **WHEN** `add route /users/:id/details` succeeds
- **THEN** it creates `src/routes/users/[id]/details/route.ts`, and required and optional catch-all parameters use `[...name]` and `[[...name]]`

#### Scenario: Friendly email name is entered

- **WHEN** a user enters `Order Receipt` for an email in the `orders` service
- **THEN** the preview and plan identify `emails/order-receipt.email.ts`, `src/templates/emails/order-receipt.tsx`, `orderReceipt`, and its domain-qualified stable identity before any write

#### Scenario: Friendly notification name is entered

- **WHEN** a user enters `Order Shipped` for a notification in the `orders` service
- **THEN** the preview and plan identify `notifications/order-shipped.notification.ts`, `orderShipped`, and its domain-qualified stable identity before any write

## ADDED Requirements

### Requirement: The first notification prepares the project

`relkit add notification` SHALL write the descriptor, with `input` and `content` and no other option unless
a flag asks for one, and, when the application has no notifications service, the service without options and
its route files. It SHALL write no route for a function that is for handlers. It SHALL say that a migration
has to be created and SHALL NOT create or apply one. `--service-folder` SHALL choose the folder,
`notifications` by default.

#### Scenario: No route for groups

- **WHEN** the first notification is added
- **THEN** no route file names `addToGroup`, `removeFromGroup` or `removeUser`

#### Scenario: The first one

- **WHEN** `relkit add notification order-shipped --service orders` runs in an application with sign-in
- **THEN** the project passes `relkit check` as written, and the output names `relkit db migrate create`

#### Scenario: The second one

- **WHEN** another notification is added
- **THEN** only its descriptor is written

#### Scenario: The folder is taken

- **WHEN** the application has its own service in `src/services/notifications`
- **THEN** the command writes nothing and names `--service-folder`

### Requirement: Add notification can add the push entry

`--provider fcm|onesignal` SHALL add the adapter package and an entry of `providers.push`, and SHALL turn push
on in the new descriptor. The names SHALL come from one table of shipped adapters. For an adapter that
declares `identity` it SHALL also write the route of `getPushIdentity`.

#### Scenario: With OneSignal

- **WHEN** `relkit add notification order-shipped --service orders --provider onesignal` runs
- **THEN** the project has the route `POST /notifications/push/identity`, passes `relkit check` as written,
  and `relkit dev` starts without a OneSignal variable

#### Scenario: With Firebase

- **WHEN** `relkit add notification order-shipped --service orders --provider fcm` runs
- **THEN** `relkit.config.ts` has `providers: { push: { default: fcm() } }`, and `relkit dev` starts without
  a Firebase variable

#### Scenario: A prepared adapter

- **WHEN** `--provider novu` is given
- **THEN** the command fails and lists the adapters that exist
