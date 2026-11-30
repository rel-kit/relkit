# Evidence: Realtime (section 5)

Linked from [`report.md`](report.md). Repository paths are relative to the repository root.

## 5.1 Exports of `relkit/realtime`, `relkit/realtime/operation-id` and `@relkit/client/react`

Recorded on 2026-11-30 from the entries on this branch before the change, listed with the compiler's
module exports (`relkit-typescript`, `getExportsOfModule`). "Used by" lists the importers outside
`packages/relkit/src`, found with `rg` over the repository (generated docs and plans excluded). The
verdicts are those of D6:

- **Application API**: a guide describes it, or it is the type of something a guide describes.
- **Provider API**: a provider package (`@relkit/redis`, `@relkit/cloudflare`, the local provider in
  `relkit/providers-local`) or the conformance suite needs it. It moves to the new entry
  `relkit/realtime/provider`, which takes the place `relkit/jobs/adapter` has for jobs and belongs to
  the Core row "Provider and adapter contract".
- **Internal**: only RelKit's own packages and tests import it. It leaves the public entry.

Every internal verdict was decided by the lead under the owner's delegation, 2026-11-30, to revisit.
The reason is given per row. The rule applied throughout: prefer the smaller public surface.

### `relkit/realtime` (77 exports before, 17 after)

| Export                                                                                                                                                                                               | Kind        | Used by                                                                               | Verdict         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------- | --------------- |
| `defineChannel`                                                                                                                                                                                      | value       | every guide, examples, templates                                                      | Application API |
| `DefineChannelOptions`, `ChannelDescriptor`                                                                                                                                                          | type        | the options and result of `defineChannel`; root `relkit` exports both                 | Application API |
| `ChannelGuard`, `ChannelClientPolicy`, `ChannelReplay`, `ChannelPresence`, `MemberPresenceDescriptor`                                                                                                | type        | the `client`, `replay` and `presence` options the access and presence guides describe | Application API |
| `ChannelTriggerOptions`, `TriggerReceipt`                                                                                                                                                            | type        | the `idempotencyKey` option and the confirmation of `trigger()`                       | Application API |
| `CountPresence`, `MemberPresence`, `PresenceMember`, `PresenceSnapshot`                                                                                                                              | type        | the result of `getPresence()`; `@relkit/client/react` re-exports two                  | Application API |
| `ChannelCheckpoint`                                                                                                                                                                                  | type        | `@relkit/client` hook and manager types (recovery guide)                              | Application API |
| `ChannelValidationError`                                                                                                                                                                             | value       | the failure of `defineChannelEffect` in `relkit/effect`                               | Application API |
| `createOperationId`                                                                                                                                                                                  | value       | the `idempotencyKey` "created by RelKit"; tests, Redis conformance                    | Application API |
| `RealtimeProvider`, `RealtimeLimits`, `RealtimeScope`, `ChannelEventRecord`, `ChannelEventPage`                                                                                                      | type        | `@relkit/redis`, `@relkit/cloudflare`, `@relkit/testing`                              | Provider API    |
| `AppendChannelEvent`, `LookupAppendReceipt`, `AppendReceiptLookup`, `ReadChannelEvents`, `WaitForChannelEvents`                                                                                      | type        | members of `RealtimeProvider`; `@relkit/testing` conformance                          | Provider API    |
| `PresenceLeaseRequest`, `ReadPresenceRequest`, `AcquirePresenceLease`, `RenewPresenceLease`, `ReleasePresenceLease`                                                                                  | type        | members of `RealtimeProvider`                                                         | Provider API    |
| `createProviderRealtimeDispatcher`, `setActiveRealtimeDispatcher`, `runWithRealtimeDispatcher`, `RealtimeDispatcher`, `ProviderRealtimeDispatcherOptions`                                            | value, type | the generated server, `@relkit/testing`, repository tests                             | Internal (1)    |
| `currentRealtimeDispatcher`, `RealtimeDispatcherService`, `RealtimeDispatcherLive` and the `Effect` forms of the dispatcher functions                                                                | value       | the package only                                                                      | Internal (2)    |
| `RealtimeProviderSource`, `RealtimeProviderSourceService`, `providerSourceLayer`, `limitsForEffect`, `triggerProviderEffect`, `readProviderPresenceEffect`, `createProviderRealtimeDispatcherEffect` | value, type | the package only                                                                      | Internal (2)    |
| `RealtimeTelemetry`, `RealtimeTelemetryLive`, `RealtimeTelemetryService`, `RealtimeOperation`, `observeRealtime`                                                                                     | value, type | the package only                                                                      | Internal (3)    |
| `defineChannelEffect`                                                                                                                                                                                | value       | Effect applications, through `relkit/effect`, which keeps it                          | Internal (4)    |
| `triggerChannelEffect`, `getChannelPresenceEffect`, `isChannelDescriptor`, `isChannelDescriptorEffect`                                                                                               | value       | the package and its own tests                                                         | Internal (5)    |
| `ChannelDescriptorAny`, `ChannelDescriptorData`, `ChannelClientFor`, `ChannelClients`, `ChannelGrant`                                                                                                | type        | the package only; `ChannelGrant` is used by nothing                                   | Internal (6)    |
| `RealtimeDispatcherError`, `RealtimeActionError`, `RealtimeProviderError`, `OperationIdFailure`                                                                                                      | value       | the package only; the Promise forms never reject with them                            | Internal (7)    |
| `OperationIdError`, `parseOperationId`, `operationIdTimestamp`, their `Effect` forms, `createOperationIdEffect`, `OperationIdEntropy`, `OperationIdEntropyLive`                                      | value       | see `relkit/realtime/operation-id` below                                              | Internal (8)    |

Reasons, each decided by the lead under the owner's delegation, 2026-11-30, to revisit:

1. The generated server and `@relkit/testing` install a dispatcher; an application never does. They
   move to the first-party entry `relkit/host`, which already serves emitted hosts. Replacement:
   none for applications; RelKit imports them from `relkit/host`.
2. The dispatcher's Effect services and provider wiring are the implementation of `trigger()` and
   `getPresence()`. Replacement: none; call `context.channels.<name>`.
3. Telemetry is configured through the application's observability, not per area. Replacement: none.
4. `relkit/effect` is the documented home of every `define*Effect`. Replacement: `defineChannelEffect`
   from `relkit/effect`.
5. A handler publishes through `context.channels.<name>` or `getRelkit().channels`, and the compiler
   finds channels itself. Replacement: `context.channels.<name>.trigger()` and `.getPresence()`.
6. These are shapes behind `ChannelDescriptor` and `context.channels`; no guide names them.
   Replacement: `ChannelDescriptor`, and the type of `context.channels.<name>`.
7. The Promise forms reject with a `TypeError`, an `Error` or the provider's own error, so no
   application can receive these classes. Replacement: none.
8. Operation IDs keep one home each: `createOperationId` here for idempotency keys, the parse and
   check API in `relkit/realtime/operation-id`. Replacement: `relkit/realtime/operation-id`.

The provider types move to `relkit/realtime/provider` (Provider API). Replacement for the changeset:
import them from `relkit/realtime/provider`. `TriggerReceipt`, `ChannelCheckpoint` and
`PresenceSnapshot` are exported from both entries, because the provider interface returns them.

### `relkit/realtime/operation-id` (9 exports before, 3 after)

| Export                                                                                                                            | Kind  | Used by                                                           | Verdict         |
| --------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------- | --------------- |
| `createOperationId`                                                                                                               | value | `@relkit/testing` conformance                                     | Application API |
| `parseOperationId`                                                                                                                | value | `@relkit/client` wire tests; checks a key received from a browser | Application API |
| `OperationIdError`                                                                                                                | value | what both functions throw                                         | Application API |
| `operationIdTimestamp`                                                                                                            | value | the package's own test                                            | Internal (9)    |
| `createOperationIdEffect`, `parseOperationIdEffect`, `operationIdTimestampEffect`, `OperationIdEntropy`, `OperationIdEntropyLive` | value | the package only (agents, runtime-hono)                           | Internal (9)    |

9. Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the entropy service and
   Effect forms exist for RelKit's own deterministic tests and the agent runtime, and the timestamp
   is an implementation detail of the receipt window. Replacement: none; `parseOperationId` checks
   the window.

### `@relkit/client/react` (realtime exports, unchanged)

`@relkit/client` is Core, so no export changes (proposal: no public API of a Core package changes).

| Export                                                                          | Kind  | Used by                                     | Verdict         |
| ------------------------------------------------------------------------------- | ----- | ------------------------------------------- | --------------- |
| `useChannel`, `useRealtime`                                                     | value | the React guide, `_frontend/channel.mdx`    | Application API |
| `UseChannelOptions`, `UseChannelResult`, `ChannelHandlers`, `UseRealtimeResult` | type  | options and results of the two hooks        | Application API |
| `ChannelRegistry`, `ChannelSelector`, `ClientChannelContract`                   | type  | the generated client registry augments them | Application API |
| `CountPresence`, `MemberPresence`                                               | type  | the presence result of `useChannel`         | Application API |

## 5.2 The public entries after the review

- `relkit/realtime` (`packages/relkit/src/realtime/index.ts`) exports the 17 Application API names of 5.1. The rest of the package imports the whole area from `src/realtime/internal.ts`, which is not an entry.
- `relkit/realtime/provider` (new, `src/realtime/provider.ts`) exports the 13 provider types and the five records they carry (`ChannelCheckpoint`, `ChannelEventRecord`, `PresenceSnapshot`, `RealtimeScope`, `TriggerReceipt`): 18 names. `@relkit/redis`, `@relkit/cloudflare` and `@relkit/testing` import from it.
- `relkit/realtime/operation-id` (`src/realtime/operation-id.ts`) exports `createOperationId`, `parseOperationId` and `OperationIdError`; the implementation moved to `operation-ids.ts`.
- `relkit/host` (first-party) adds `createProviderRealtimeDispatcher`, `setActiveRealtimeDispatcher`, `runWithRealtimeDispatcher`, `RealtimeDispatcher` and `ProviderRealtimeDispatcherOptions`. The generated server (`build-server-application.ts`) and `@relkit/testing`'s `application-realtime.ts` import them from there.
- `relkit/effect` keeps `defineChannelEffect`.
- `.changeset/realtime-surface.md` lists every name that moved or left, with its replacement, for 10.1.

Verification on 2026-11-30:

- `bun run test:types`: passes (type fixtures and editor assertions).
- `bun x turbo run build typecheck` for `relkit`, `@relkit/testing`, `@relkit/redis`, `@relkit/cloudflare`, `@relkit/local`, `@relkit/cli` and `@relkit/client`: 26 of 26 tasks pass. The three provider packages are `@relkit/local`, `@relkit/redis` and `@relkit/cloudflare`.
- `bun x turbo run build typecheck --filter='./examples/*' --filter=create-relkit` (create-relkit packs the templates): 46 of 46 tasks pass.
- `bun run check` (boundaries, maturity, file size, breaking migrations) passes; `bun run generate:check` in `apps/docs` reports the generated reference current after `bun run generate`; `tests/unit/release-first-party-exports.test.ts` and `tests/unit/maturity.test.ts` pass (10 tests).
- The generated server's realtime import: `packages/cli/tests/dev-reload/realtime-origin.test.ts` serves a channel through a real `relkit dev` and receives a published event. With the generated import pointed back at `relkit/realtime` it fails with `createProviderRealtimeDispatcher is not a function`; restored, it passes.
- Realtime suites: the `relkit` realtime Vitest project (35 tests), the local provider against the conformance suite, the client session, the local provider and the four runtime-RPC Vitest files (22 tests), and the three `*.bun.test.ts` files, the client compatibility tests and the Durable Object test under `bun test` (16 tests) pass.
