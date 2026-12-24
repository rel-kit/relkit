## ADDED Requirements

### Requirement: Notifications are a dependency kind

`dependencies` SHALL accept `notifications`, a list of notification names or of service names, typed from the
application's notifications. A notification SHALL NOT be a member of `defineService`. A dependency on a
notification of another service SHALL follow the rule of emails.

#### Scenario: A listed notification

- **WHEN** a function lists `"orders.orderShipped"` under `dependencies.notifications`
- **THEN** `context.notifications.orders.orderShipped.send` takes that notification's input type, and a user
  ID or a list of them as `to`

#### Scenario: A misspelled name

- **WHEN** a function lists `"orders.orderShiped"`
- **THEN** type-checking reports one error on the name

### Requirement: A push connection is typed by the application

`connection` of a notification's push SHALL accept only the keys of `providers.push`.

#### Scenario: A job service as a connection

- **WHEN** a push sets `connection` to the key of a job service
- **THEN** type-checking reports one error on it

### Requirement: Provider options and audiences are typed by the selected entry

`channels.push.provider` and, for a broadcast, `to` of `send` SHALL be typed from the adapter of the
`providers.push` entry the notification selects.

#### Scenario: Another provider's field

- **WHEN** a notification whose entry is `fcm()` sets `provider: { android_channel_id: "orders" }`
- **THEN** type-checking reports one error on that key

#### Scenario: Another provider's audience

- **WHEN** a broadcast whose entry is `onesignal()` is sent with `to: { provider: { topic: "news" } }`
- **THEN** type-checking reports one error on `topic`

#### Scenario: Two entries

- **WHEN** `providers.push` holds `fcm()` as `app` and `onesignal()` as `news`, and a broadcast sets
  `connection: "news"`
- **THEN** its `to` takes OneSignal's audiences and not a topic
