# Evidence: Realtime requirements tied to tests (5.4 to 5.7)

Linked from [`realtime.md`](realtime.md). "Existing" is a test that was in the repository; "new" was
written for the task, seen to fail with the behaviour broken, and passes restored.

A note on method: the runtime-RPC suites import the built `relkit`. A break is therefore applied to
the source, `relkit` is rebuilt, the test runs, the source is restored with a fresh modification
time and `relkit` is rebuilt again. A first round of breaks restored the source with its old
modification time, so `tsc -b` kept the broken build; every break below was run again from a clean
build, and the restored build was checked (`tsc -b --force`) before the next task.

## 5.4 Access

| Requirement or scenario                                                                                                                             | Test                                                                                                                                                                                                                 | Status                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| The guard throws, returns a malformed result, finds no session: refused before any frame                                                            | `tests/runtime-rpc/runtime-hono/realtime-access.test.ts` "a guard that %s denies the subscription before any frame"                                                                                                  | new                                            |
| The guard times out: refused                                                                                                                        | same file, "a guard that does not answer in time denies the subscription" (the 10 s bound)                                                                                                                           | new                                            |
| A backend-only channel: refused to a client                                                                                                         | same file, "a backend-only channel is refused to a client"                                                                                                                                                           | new                                            |
| A backend-only channel: absent from the generated client registry                                                                                   | `packages/cli/tests/client-generator/registry-document.test.ts` "filters internal channels and non-client agents"                                                                                                    | existing, seen to fail with the filter removed |
| A known channel ID with valid parameters and a checkpoint is not access                                                                             | same file, "a known channel ID with valid parameters and a checkpoint is not access"                                                                                                                                 | new                                            |
| The guard runs again on an open subscription before an event is sent; withdrawn access stops it, no later event arrives, its presence lease is gone | same file, "the guard runs again before each event, and withdrawn access ends the subscription"                                                                                                                      | new                                            |
| A checkpoint from another session is refused with a typed gap                                                                                       | same file, "a checkpoint issued to another session is refused with a typed gap"; at the provider, the conformance case `foreign-session-checkpoint` (5.6)                                                            | new                                            |
| A refused origin: 403 `origin-denied`, no channel opened                                                                                            | `packages/relkit/tests/runtime-hono/websocket-origin.test.ts` (foreign and opaque origins); `realtime-session-guard.test.ts` and `.bun.test.ts` over a real socket                                                   | new and existing                               |
| In production an upgrade without `Origin` is refused the same way                                                                                   | `websocket-origin.test.ts` "in production an upgrade without Origin is refused"; `packages/cli/tests/commands/build-server-trusted-service.test.ts` (the generated server's `trustedService` is false in production) | new and existing                               |
| Every subscribe call on an accepted connection still passes the guard                                                                               | `realtime-session-guard.test.ts` "a session guard serves its own company over HTTP and over a WebSocket"                                                                                                             | existing                                       |

Seen to fail with the behaviour broken (each break reverted, `relkit` rebuilt):

| Break                                                                                                    | Tests that failed                                                                                                                             |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `ClientAuthorization` treats a thrown or timed-out guard as allowed and any non-`false` answer as `true` | throws, malformed result, does not answer in time                                                                                             |
| `ClientAuthorization` ignores the guard's answer                                                         | finds no session, known channel ID, withdrawn access                                                                                          |
| `channelContext` no longer refuses `client: "internal"`                                                  | backend-only channel                                                                                                                          |
| The local provider's `scopeGap` no longer compares the session epoch                                     | checkpoint of another session                                                                                                                 |
| The presence lease is not released when the observation ends                                             | withdrawn access (the count stays 1)                                                                                                          |
| No re-authorization after the subscription opens (page read, each record, each frame)                    | withdrawn access (the guard is not called again). Removing one of the three points alone does not fail it: each of the other two still denies |
| `isTrustedServiceCall` treats every request without `Origin` as a service call                           | in production an upgrade without `Origin`                                                                                                     |
| The upgrade middleware skips `assertWebSocketRequest`                                                    | foreign origin, opaque origin, production without `Origin`                                                                                    |

Removing only the `origin === null` test of `assertWebSocketOrigin` does not fail any test: a
missing origin also fails the comparison with the request's own origin.

### What the code does that the guide does not say (findings for 5.8)

- **F4, no grant.** The guide and the delta say a check creates a grant for at most 60 seconds. The
  gateway keeps no grant: it runs the guard for every page it reads, for every retained record it
  sends and for every frame (`realtime-observation.ts`). A probe counted 13 guard calls for one
  subscription, one presence frame and three events.
- **F5, when a withdrawal takes effect.** A probe opened a subscription, read event 1 of three
  appended events, then made the guard deny: events 2 and 3 and a `caught-up` frame still arrived,
  because they were authorized and sent before the change, and the next read, after the 15-second
  wait for new events, was refused with `NOT_FOUND`. An event appended after the denial is never
  sent (the withdrawn-access test). The guide says frames "queued under the old grant" are removed.

## 5.4 Verification

- `bun x vitest run tests/runtime-rpc/runtime-hono/realtime-access.test.ts`: 8 pass.
- `bun x vitest run packages/relkit/tests/runtime-hono/websocket-origin.test.ts`: 4 pass.
- `registry-document.test.ts` "filters internal channels": passes; fails with the filter removed.
