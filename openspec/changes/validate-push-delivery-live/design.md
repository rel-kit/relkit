# Design

## Context

The adapters, the worker and the browser halves are built and tested against stand-ins (task 6.3 of
`openspec/changes/archive/2026-12-25-add-notifications/tasks.md`). Live accounts can differ from the
documented API in answers, delays, limits and what a browser shows. RelKit records that a provider accepted
a push; only a person or a browser can say that it arrived.

## Goals / Non-Goals

**Goals:**

- Evidence for each row of the list below, from a live provider.
- Every difference becomes a stand-in test, so CI keeps checking it without keys.

**Non-Goals:**

- Live providers in CI. The keys never leave the owner's machine.
- Proof for every device and browser.

## Decisions

### D1. The owner provides the accounts and the keys

The owner creates the projects, puts the variables in the scratch application's ignored `.env`, and runs any
sign-in. Agents never ask for a key in chat, print one, or put one in a file that Git tracks. The names are
those of the integration pages: `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`, `ONESIGNAL_APP_ID`,
`ONESIGNAL_API_KEY` and `ONESIGNAL_IDENTITY_KEY`.

- Firebase: a test project whose service account has the role `roles/firebasecloudmessaging.admin`, a web
  app, and a Web Push key pair.
- OneSignal: an app used for nothing else. Turning on Token Identity Verification stops every client that
  sends no token, so it must not be an app with users. An app for `localhost` has its own App ID.

### D2. A scratch application, outside the repository

A generated project with `relkit add notification`, like the one of task 6.2, with the packages built from
the checkout. `examples/commerce` stays free of provider accounts. One application serves both providers
through two entries.

### D3. What is checked

| Check                     | Firebase | OneSignal | Evidence                                          |
| ------------------------- | -------- | --------- | ------------------------------------------------- |
| Push to one user          | Yes      | Yes       | Row `sent`, and the push shown                    |
| Click opens the `url`     | Yes      | Yes       | The page that opened, on a phone and on a desktop |
| Group join and push       | Yes      | Yes       | Shown to a member, not to another user            |
| Broadcast                 | Yes      | Yes       | Shown on two browsers                             |
| Sign-out                  | Yes      | Yes       | No push after it                                  |
| Dead address              | Yes      | No        | Device row removed                                |
| Wrong key, then corrected | Yes      | Yes       | Rows wait, no device removed, then sent           |
| Verified sign-in          | No       | Yes       | Accepted with a token, refused without one        |
| Group before sign-in      | No       | Yes       | Shown to the user who signs in later              |
| Runs on Node 24           | Yes      | Yes       | The first row again, on Node                      |

"No" means that the provider has no such behaviour through RelKit. OneSignal holds the devices itself.

### D4. What is recorded

`tasks.md` records the date, the versions, the result and the provider's answer with tokens, keys, message
IDs and user IDs removed. Screenshots and raw logs stay out of Git.

## Risks / Trade-offs

- [A broadcast reaches people] → Only test projects without users, checked before the first broadcast.
- [Identity verification takes up to an hour on web pages] → It is the last OneSignal check, with a wait.
- [A phone needs HTTPS] → The owner chooses a tunnel or a preview deployment, and approves any cost. Desktop
  browsers use `localhost`.
- [iOS shows web pushes only for a site on the Home Screen] → Android first; iOS is recorded as tried or not.
