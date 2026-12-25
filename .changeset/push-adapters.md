---
"@relkit/fcm": minor
"@relkit/onesignal": minor
"@relkit/testing": minor
---

Labs: `@relkit/fcm` and `@relkit/onesignal` push adapters for `providers.push`, both over the provider's HTTP API without its SDK. `fcm()` sends to each device a user registered, through Firebase Cloud Messaging, and reads `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY`. A group is a topic under `groupPrefix`, and an audience is a `topic` or a `condition`. `onesignal()` sends to a user in every language of the message and reads `ONESIGNAL_APP_ID`, `ONESIGNAL_API_KEY` and `ONESIGNAL_IDENTITY_KEY`; `identityKey: false` turns identity tokens off. A group is a tag on the user, an audience is one of segments, filters, users or subscriptions, and it cancels a push, deletes a removed user at OneSignal and signs the token `getPushIdentity` returns. In a browser, `usePush` takes `fcmWeb()` from `@relkit/fcm/client`, which needs the package `firebase`, or `oneSignalWeb()` from `@relkit/onesignal/client`. `@relkit/testing/push-conformance` exports `createPushConformanceHarness`, which checks a push adapter against the contract, each operation it declares included.
