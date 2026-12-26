# Validate push delivery against live providers

## Why

`add-notifications` (pull request 280) proved push delivery against local stand-ins of the Firebase and
OneSignal APIs, because no provider keys were available. No push has reached a real device yet, and both
integration pages say so. This change closes that gap before notifications are announced.

It is planned work: the owner starts it when the test projects and a device are ready.

## What Changes

- Send real pushes through `@relkit/fcm` and `@relkit/onesignal` with the owner's test projects: one user,
  one group and one broadcast through each.
- Prove what only a live account can show: a click on a push on a device, a verified sign-in at OneSignal,
  and a group push at OneSignal to a user who signs in after joining.
- Run the OneSignal path on Node as well as Bun, and the scratch application on MySQL.
- Fix what the live run shows to be wrong, each fix with a test against the stand-in that fails without it.
- Replace "Not yet tested against a live project" on both integration pages with what was tested.

Not in this change: new push features, another provider, native mobile SDKs, load tests, moving
notifications from Labs to Core, and the other leftovers of `add-notifications`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The change checks requirements that `push-delivery` and `notifications` already hold, so
`.openspec.yaml` sets `skip_specs: true`. If a live answer shows that a requirement is wrong, remove that
line and add the delta before the fix.

## Impact

- `integrations/packages/fcm`, `integrations/packages/onesignal` and the push worker, only where a live
  run finds a fault.
- `apps/docs/content/docs/integrations/fcm.mdx` and `onesignal.mdx`.
- The owner's Firebase and OneSignal test projects. No production project and no real users.
