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

## 5.5 Publication

| Requirement or scenario                                                                                                              | Test                                                                                                                                                                                                     | Status           |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `trigger()` validates parameters and payload before the append; an invalid payload appends nothing and fails with a validation error | `packages/relkit/tests/realtime/channel-effect.test.ts` "trigger validates parameters and payload before dispatch" (the dispatcher is never called); `channel.test.ts` "backend methods validate values" | existing         |
| The confirmation carries the event ID, the checkpoint, the profile and epoch, and whether it was a duplicate                         | `packages/relkit/tests/providers-local/realtime-publication.test.ts` "the confirmation names the event, its checkpoint, the profile and the epoch" (local provider)                                      | new              |
| `accepted: true` is the provider's atomic append; a subscriber that disconnects after it recovers by replay                          | the receipt test above; the reconnect is `realtime-replay.test.ts` "a subscriber that disconnects after an append receives it on reconnect" (5.6)                                                        | new              |
| A repeated publication with the same key and content returns the first confirmation as a duplicate, with one event                   | `realtime-publication.test.ts` "a publication repeated with its key returns the first confirmation as a duplicate"; conformance `idempotent-append`                                                      | new and existing |
| The same key with other content fails and appends nothing                                                                            | `realtime-publication.test.ts` "a key reused for other content fails and appends nothing"; conformance `idempotency-conflict` (new case in `@relkit/testing`)                                            | new              |
| RelKit never retries a publication                                                                                                   | `realtime-publication.test.ts` "RelKit never retries a publication whose append failed"                                                                                                                  | new              |
| A key outside its 24-hour window is refused                                                                                          | `provider-dispatcher.test.ts` "idempotent trigger records a semantic digest and expiry" (`IDEMPOTENCY_WINDOW_EXPIRED`)                                                                                   | existing         |

Seen to fail with the behaviour broken (each break reverted):

| Break                                                                      | Tests that failed                                                             |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| The local provider's receipt names another epoch                           | the confirmation test                                                         |
| The local provider ignores an existing receipt and appends again           | the duplicate test and the reused-key test                                    |
| The local provider accepts a reused key with other content                 | the reused-key test; conformance `idempotency-conflict` on the local provider |
| The dispatcher retries a failed append once (`Effect.retry({ times: 1 })`) | the no-retry test                                                             |

Verification: `realtime-publication.test.ts` 4 pass; the `relkit` tests typecheck passes; the local provider
passes every realtime conformance case except `backend-failure`, which it skips
(`packages/testing/tests/conformance/local-storage.test.ts`); `@relkit/testing` builds and
type-checks.

## 5.6 Replay and gaps

Behaviour a provider decides is a case of `@relkit/testing`'s realtime conformance suite
(`packages/testing/src/realtime-conformance-recovery.ts`); behaviour the gateway decides is a
runtime-RPC test (`tests/runtime-rpc/runtime-hono/realtime-replay.test.ts`).

| Requirement or scenario                                                                       | Test                                                                                                                                                  | Status           |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| A fresh subscription starts at the live tail and reports `caughtUp` without replaying history | `realtime-replay.test.ts` "a fresh subscription starts at the live tail without replaying history"                                                    | new              |
| A brief disconnect with replay: every event since the checkpoint, in order, then `caughtUp`   | `realtime-replay.test.ts` "a subscriber that disconnects after an append receives it on reconnect"; conformance `read-after-checkpoint`               | new and existing |
| An event appended during the handoff is received exactly once                                 | conformance `replay-handoff`                                                                                                                          | new              |
| The channel declares no replay: a gap, then `caughtUp` on a new live tail                     | `realtime-replay.test.ts` "a reconnect to a channel without replay is a gap, then a new live tail" (`replay-disabled`)                                | new              |
| A checkpoint of an earlier provider epoch is a typed gap                                      | conformance `provider-reset-checkpoint`                                                                                                               | new              |
| A checkpoint older than the retention is a typed gap, not an empty replay                     | conformance `expired-retention`; `packages/relkit/tests/providers-local/realtime.test.ts` "expired events are omitted and reject expired checkpoints" | new and existing |
| A checkpoint of another session is a gap (5.4)                                                | conformance `foreign-session-checkpoint`                                                                                                              | new              |
| Two instances: an append through one reaches the other                                        | conformance `wake-on-append`, `concurrent-appends` (each case runs two instances on one backend)                                                      | existing         |

Seen to fail with the behaviour broken (each break reverted and the package rebuilt):

| Break                                                                      | What failed                                                              |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| The local provider returns retained events for a read without a checkpoint | "a fresh subscription starts at the live tail"                           |
| The gateway ignores the client's checkpoint on a channel with replay       | "a subscriber that disconnects after an append receives it on reconnect" |
| The gateway sends no `replay-disabled` gap                                 | "a reconnect to a channel without replay is a gap"                       |
| `scopeGap` ignores the session epoch                                       | conformance `foreign-session-checkpoint` on the local provider           |
| `scopeGap` ignores the provider epoch                                      | `provider-reset-checkpoint`                                              |
| The local provider no longer reports an expired range                      | `expired-retention`                                                      |
| The local provider's wait ignores an event already after the checkpoint    | `replay-handoff` and `wake-on-append`                                    |
| The local read includes the checkpoint's own event                         | `replay-handoff` and `read-after-checkpoint`                             |
| The Redis provider's wait never sees a change                              | `replay-handoff` and `wake-on-append` on Redis                           |

A first attempt at the first break did not fail: the replacement did not type-check, so `tsc` emitted
nothing and the old build ran. The break was repeated with a cast and failed as recorded.

Verification on 2026-11-30:

- Local provider: `packages/testing/tests/conformance/local-storage.test.ts` passes every realtime
  case but `backend-failure`, which it skips without a failing backend.
- Redis provider, against a local Docker `redis:7-alpine` (image digest
  `sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`), with
  `REDIS_URL=redis://127.0.0.1:<port>`: `bun test integrations/packages/redis/tests/runtime-conformance.test.ts`
  passes (2 tests, Bun and Node), and the module prints all 15 realtime cases `pass` on Bun 1.3.10
  and on Node 24.22.2, `backend-failure` included.
- `realtime-replay.test.ts`: 3 pass.

## 5.7 Presence

| Requirement or scenario                                                                                                          | Test                                                                                                                                                                                                                                                    | Status           |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| No presence unless declared; `"count"` exposes a connection count with its freshness                                             | `tests/types/realtime.ts` and `tests/types/client-react.ts` (no `getPresence` and no `presence` without a declaration, no members on count); conformance `presence`                                                                                     | existing         |
| A lease ends on unsubscribe                                                                                                      | conformance `presence` (release); `realtime-presence.test.ts` (the count returns to 0 after both tabs close)                                                                                                                                            | existing and new |
| A tab crashes: its connection leaves the count when the lease expires                                                            | conformance `presence-expiry`                                                                                                                                                                                                                           | new              |
| A lease ends when access is revoked                                                                                              | `realtime-access.test.ts` "withdrawn access ends the subscription" (5.4)                                                                                                                                                                                | new              |
| `getPresence()` has no side effect; a backend read leaves the counts unchanged                                                   | conformance `presence-read-only`; `realtime-presence.test.ts` "a backend presence read joins nothing and changes no count"; `packages/relkit/tests/providers-local/realtime.test.ts` "presence inspection is side-effect free and deduplicates members" | new and existing |
| Member presence only on a protected channel                                                                                      | `channel.test.ts` "allows presence-only channels and protects member presence"                                                                                                                                                                          | existing         |
| Two tabs of one member: two connections, one member                                                                              | conformance `presence-one-member`; `realtime-presence.test.ts` "two tabs of one member are two connections and one member with an opaque ID"                                                                                                            | new              |
| Member information is derived on the server and matches the `member` schema; the member ID is opaque and never the provider's ID | `realtime-presence.test.ts` (the info is the `resolve` result, the ID does not carry the identity scope)                                                                                                                                                | new              |

Seen to fail with the behaviour broken (each break reverted and `relkit` rebuilt):

| Break                                                | Conformance cases that failed (local)   | Gateway test that failed |
| ---------------------------------------------------- | --------------------------------------- | ------------------------ |
| Expired leases are never filtered out                | `presence-expiry`, `presence-read-only` | none                     |
| Members are counted per lease                        | `presence-one-member`                   | two tabs of one member   |
| A presence read renews every lease of the partition  | `presence-expiry`, `presence-read-only` | none                     |
| The gateway uses the identity scope as the member ID | none                                    | two tabs of one member   |
| The gateway derives a new member ID per connection   | none                                    | two tabs of one member   |

The first form of the expiry break did not compile, so it ran the old build and nothing failed; the
helper now prints a failed build, and the break was repeated in a form that compiles.

Verification: the three new runtime-RPC files (`realtime-access`, `realtime-replay`,
`realtime-presence`) pass, 13 tests; the local provider passes the realtime conformance suite; the
Redis provider passes the presence cases on Bun and Node (5.6).
