# Evidence: Realtime findings and decisions (5.8)

Linked from [`realtime.md`](realtime.md). A finding is a behaviour the six realtime guides or the
first draft of the `realtime` delta state and the code does not have. Each is decided, and the code,
the guide or the delta was changed to the decision.

## Decisions

| Finding | The guides said                                                                               | The code does                                                                                                                                                                      | Decision                                                                                                                                                                                                                                                                                                                                                 | Changed                                                                                                                                                                                                                                                                               |
| ------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | A principal's limit is a typed 429, capacity a typed 503                                      | Every realtime limit was an internal error (500)                                                                                                                                   | Decided by the owner, 2026-11-29: the code changes.                                                                                                                                                                                                                                                                                                      | Code: the subscribe and presence endpoints answer `REALTIME_PRINCIPAL_OVERLOADED` with 429 and `REALTIME_PROVIDER_OVERLOADED` with 503 (`packages/relkit/src/runtime-hono/realtime-rpc-errors.ts`). Guide: providers. Delta: "The realtime endpoints answer a limit with 429 or 503". |
| F2      | Redis keeps events in streams that every gateway reads | One value per profile; a stream carries only notifications | Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the code changes (6.2). Reason: measurement 1 of [`redis-load.md`](redis-load.md) fails at 1 000 retained events, at 100 partitions and for keyed appends within 20 s. | Code: a stream per partition, presence and receipts under their own keys (`integrations/packages/redis/src/runtime/realtime-*.ts`). Guide: providers, with the measured figure. |
| F3      | (first draft of the delta) a refused declaration names the channel                            | The two errors do not name it                                                                                                                                                      | Already corrected in the delta before this phase.                                                                                                                                                                                                                                                                                                        | None.                                                                                                                                                                                                                                                                                 |
| F4      | A check creates a grant of at most 60 seconds                                                 | No grant: the guard runs for every page read, every record and every frame (5.4)                                                                                                   | Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the guide and the delta change. Reason: the code is stricter than the guide, and a grant cache would be new behaviour, which the design excludes.                                                                                                                              | Guide: access. Delta: "Authorization is checked again for every frame".                                                                                                                                                                                                               |
| F5      | A denied renewal removes queued frames; revocation invalidates the presence lease immediately | Frames sent before the denial still arrive; the subscription ends at its next read, up to 15 s later, and its lease is released then; no later event is sent (5.4)                 | Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the guide and the delta change. Reason: an immediate stop needs a revocation signal pushed into open streams, which is new behaviour; no event appended after the denial leaks today.                                                                                          | Guides: access, presence. Delta: "A denied check ends the subscription", presence lease wording.                                                                                                                                                                                      |
| F6      | Limits include subscriptions, and per-principal limits exist                                  | `subscriptionsPerConnection` (128) is defined in `REALTIME_RUNTIME_LIMITS` and enforced nowhere; RelKit's providers enforce no per-principal realtime limit                        | Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the guide and the delta list the limits that are enforced, and 429 applies to a limit a provider reports for one principal. Reason: enforcing a new limit is new behaviour; the smaller change is to state what holds.                                                         | Guide: providers. Delta: the limits requirement.                                                                                                                                                                                                                                      |
| F7      | A limit is answered with a typed 429 or 503 (read as covering publication)                    | A publication that hits a limit rejects `trigger()` with `REALTIME_PROVIDER_OVERLOADED` or `REALTIME_EVENT_TOO_LARGE`; the application's route answers, a 500 unless it handles it | Decided by the lead under the owner's delegation, 2026-11-30, to revisit: the statuses apply to RelKit's realtime endpoints, as F1's decision names the agent endpoints; a publication rejects with the coded error and the route decides. Reason: mapping a handler's failure to 503 would change the Core invocation failure contract for every route. | Guide: providers. Delta: the limits requirement.                                                                                                                                                                                                                                      |

No other difference was found between the six guides (`index`, `access`, `react`, `presence`,
`recovery`, `providers`) and the code, apart from F2, which 6.2 resolved. Claims checked and found true include the
local provider's 250 ms polling default, the 24-hour idempotency window, that RelKit never retries a
publication, the gap reasons of the recovery guide, member presence only on a protected channel,
the opaque member ID, and side-effect-free presence reads (tests in
[`realtime-requirements.md`](realtime-requirements.md)).

## F1: tests first

`tests/runtime-rpc/runtime-hono/realtime-limits.test.ts` uses a provider that rejects exactly as the
local and Redis providers do: a `LocalRealtimeError` carrying `REALTIME_PROVIDER_OVERLOADED`, the
local presence admission's `Error("PRESENCE_CAPACITY_EXCEEDED")`, and an error carrying
`REALTIME_PRINCIPAL_OVERLOADED`, each for a subscribe and for a presence read.

- Before the change: the six limit cases failed, each answered `INTERNAL_SERVER_ERROR` with status
  500; the control case (a provider failure that is not a limit stays 500) passed.
- After the change: 7 pass. The error is built with its status because a failure while a stream is
  read does not pass the RPC handler's status interceptor; the stream wrapper delegates `return` at
  once, and the abort and cancel-log suites still pass (Vitest and `bun test`).

The retention scenario of the delta has its own test, `packages/relkit/tests/providers-local/realtime-publication.test.ts`
"a full retention refuses the append with the overload code and keeps other partitions": partition
two fills the provider and is refused with `REALTIME_PROVIDER_OVERLOADED`, and partition one's event
is unchanged. With the retained-bytes check disabled it fails.

## Verification

- `bunx openspec validate measure-core-and-promote-realtime --strict`: valid. The first revision
  failed strict validation (a requirement over 500 characters), so the limits requirement was split
  in two.
- `bun scripts/user-text.ts` passes; `bun run check` in `apps/docs` passes after `bun run generate`.
  It also refreshed `apps/docs/content/docs/api/testing.mdx`, stale since 5.5 added the conformance
  case IDs.
- `relkit` builds and type-checks; the realtime runtime-RPC Vitest files (40 tests) and the three
  `*.bun.test.ts` files (10 tests) pass.
