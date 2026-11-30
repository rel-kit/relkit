# Evidence: Redis realtime under load (6.1 to 6.3)

The load test of design D9: two application instances on one Redis, appending to realtime channels
at several levels of active partitions, retained events and appends per second. It measures the
time and the failure rate of an append. The raw results of each run are in
[`redis-load/`](redis-load).

## The harness

`integrations/packages/redis/tests/load/` holds a harness that does not know which store it
measures, so `promote-agent-adapters` (its D10, agent state on the same Redis) reuses it with a
workload of its own:

| File                    | What it does                                                                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `harness.mjs`           | Starts a throwaway `redis:7-alpine` container (the pinned `7.4.2-alpine` image of the conformance test) unless `REDIS_URL` is set; for each level empties Redis, runs the workload's prefill, starts one process per instance and merges them |
| `worker.mjs`            | One instance: runs its share of the rate open-loop and times each operation from its scheduled start, so a store that falls behind shows it in the percentiles                                                                                |
| `stats.mjs`             | Nearest-rank p50, p95 and p99, the failure rate and the achieved rate                                                                                                                                                                         |
| `realtime-workload.mjs` | One operation is what `trigger()` costs the provider: read the epoch, then append one event of about 200 bytes to a random partition, with or without an idempotency key                                                                      |
| `run-realtime.mjs`      | The levels of D9 as sweeps from a common base, the Markdown table and the raw JSON                                                                                                                                                            |

A workload module exports `prefill({ url, profile, level })` and
`open({ url, profile, level, instance })`, which returns `{ operate(index), close() }`. A level is
any JSON object with a `name` and a `rate`. An agent-state workload opens
`createRedisAgentStateProvider` in `open` and makes `operate` one state update; its levels name the
threads, messages per thread and concurrent runs of D10.

An operation fails when it throws, when it takes more than 10 s, or when the instance already has
16 operations in flight. The last bound keeps memory safe when a store falls behind: with one JSON
value per profile, every operation in flight holds copies of that value. Each level runs for 20 s on
two Bun processes.

Run it with:

```bash
bun integrations/packages/redis/tests/load/run-realtime.mjs --out results.json
```

Machine: Apple M1 Pro, 10 cores, 16 GB, Docker 29.8.2, Bun 1.3.10, Node 24.22.2. The load average
(1, 5 and 15 minutes, from `uptime`) is recorded before and after each level. The machine was not
idle: iCloud Drive's `bird` process used about half a core during every run, and the load average
stayed between 5 and 11 from other sessions' processes, so the numbers are conservative.

## Measurement 1: one JSON value per profile (layout version 2, before 6.2)

Run on 2026-11-30 from 06:36, `uptime` before the run: `load averages: 11.13 8.13 6.83`. Raw
results: [`redis-load/layout-v2.json`](redis-load/layout-v2.json).

| Level                       | Partitions | Retained events | Receipts held | Appends/s (target → achieved) | p50 ms | p95 ms | p99 ms | Failures            | Redis memory | Load avg before → after           |
| --------------------------- | ---------: | --------------: | ------------: | ----------------------------: | -----: | -----: | -----: | ------------------- | -----------: | --------------------------------- |
| rate-p10-r10-a10            |         10 |             100 |             0 |                     10 → 10.1 |   12.8 |   30.4 |   33.9 | 0/200 (0.00 %)      |       1.3 MB | 11.13 8.13 6.83 → 10.70 8.23 6.90 |
| rate-p10-r10-a50            |         10 |             100 |             0 |                       50 → 50 |   12.4 |   28.2 |   31.6 | 0/1000 (0.00 %)     |       1.4 MB | 10.70 8.23 6.90 → 8.49 7.88 6.80  |
| rate-p10-r10-a100           |         10 |             100 |             0 |                     100 → 100 |    7.8 |   35.7 |   50.5 | 0/2000 (0.00 %)     |       1.4 MB | 8.49 7.88 6.80 → 6.29 7.41 6.66   |
| rate-p10-r10-a200           |         10 |             100 |             0 |                   200 → 199.9 |    5.3 |   31.3 |   60.9 | 0/4000 (0.00 %)     |       1.4 MB | 6.29 7.41 6.66 → 5.34 7.11 6.57   |
| rate-p10-r10-a400           |         10 |             100 |             0 |                   400 → 206.3 |   93.6 |  484.3 |  764.4 | 3849/8000 (48.11 %) |       1.4 MB | 5.34 7.11 6.57 → 6.34 7.23 6.63   |
| retained-p10-r10-a50        |         10 |             100 |             0 |                     50 → 50.1 |    9.2 |     28 |   31.6 | 0/1000 (0.00 %)     |       1.4 MB | 6.34 7.23 6.63 → 5.05 6.87 6.51   |
| retained-p10-r100-a50       |         10 |           1 000 |             0 |                     50 → 48.2 |   40.3 |    100 | 1135.8 | 10/1000 (1.00 %)    |       2.3 MB | 5.05 6.87 6.51 → 5.06 6.70 6.46   |
| retained-p10-r1000-a50      |         10 |          10 000 |             0 |                      50 → 1.7 | 3969.9 | 6658.7 | 7025.8 | 959/1000 (95.90 %)  |      21.3 MB | 5.06 6.70 6.46 → 6.18 6.83 6.51   |
| partitions-p10-r10-a50      |         10 |             100 |             0 |                       50 → 50 |   11.9 |   30.1 |   35.6 | 0/1000 (0.00 %)     |       1.4 MB | 6.18 6.83 6.51 → 5.44 6.63 6.45   |
| partitions-p100-r10-a50     |        100 |           1 000 |             0 |                     50 → 21.1 |  214.5 | 4329.1 | 5105.2 | 551/1000 (55.10 %)  |       2.6 MB | 5.44 6.63 6.45 → 6.54 6.76 6.50   |
| partitions-p1000-r10-a50    |      1 000 |          10 000 |             0 |                      50 → 1.7 | 3627.3 | 6836.5 | 7071.6 | 958/1000 (95.80 %)  |      21.3 MB | 6.54 6.76 6.50 → 7.80 7.04 6.60   |
| receipts-p10-r10-a50-k0     |         10 |             100 |             0 |                     50 → 21.9 |   38.7 | 4078.2 | 5132.8 | 525/1000 (52.50 %)  |       3.5 MB | 7.80 7.04 6.60 → 8.45 7.26 6.69   |
| receipts-p10-r10-a50-k10000 |         10 |             100 |        10 000 |                      50 → 0.3 | 8688.4 | 9500.3 | 9500.3 | 992/1000 (99.20 %)  |      85.3 MB | 8.45 7.26 6.69 → 8.55 7.39 6.76   |
| receipts-p10-r10-a50-k50000 |         10 |             100 |        50 000 |                        50 → 0 |      – |      – |      – | 1000/1000 (100 %)   |     151.2 MB | 8.55 7.39 6.76 → 8.56 7.46 6.80   |

"Retained events" is partitions × events kept per partition. In the `receipts` rows every append
carries an idempotency key, and "Receipts held" is how many receipts the profile already held, as a
day of keyed appends leaves them (the dispatcher keeps each for 24 hours).

The failures are the 5-second compare-and-set deadline (`Redis RelKit state update timed out.`),
the harness timeout, and appends refused because 16 were already in flight behind a slow one.

What the numbers show:

- **The value grows with everything the profile retains, and every append rewrites it.** At 1 000
  retained events p95 is 100 ms with 1 % failures; at 10 000 almost every append fails, whether the
  events sit in 10 partitions or 1 000.
- **Every partition contends for one key.** Two instances on 100 partitions fail 55 % of appends at
  50 per second: an append that loses the race reads, rewrites and retries the whole value.
- **Idempotency receipts are never pruned on Redis.** Only the filesystem store prunes expired
  receipts; the Redis store keeps every receipt in the value. Keyed appends at 50 per second fail
  half the time within the first 20 s, and fail entirely once the profile holds 10 000 receipts,
  which an application reaches after about three minutes of keyed appends at 50 per second.
- **Rate alone is not the limit.** At 10 partitions with 10 events each, the value stays small and
  200 appends per second pass; at 400 per second Redis runs the script but the instances fall behind.

### Applying the lead's rule

The highest level whose p95 stays within 50 ms (D9 names no latency) with a failure rate under
0.1 % is `rate-p10-r10-a200`: 200 appends per second over 10 partitions holding 100 events, with no
idempotency key. Halved for margin: 100 appends per second, 10 partitions, 100 retained events and no
idempotency keys.

That does not meet D9. Core on realtime is a promise about the Redis provider at the limits the code
enforces: 10 000 active partitions, 256 MiB retained and a 24-hour receipt window
(`REALTIME_RUNTIME_LIMITS`). A figure that excludes idempotency keys, which `trigger()` offers, and
stops at 10 partitions and 100 events, would promise a toy. F2 is therefore not accepted: the layout
changes through task 6.2, and the figure Core promises is the rule applied to measurement 2.

## Measurement 2: a stream per partition (layout version 3, after 6.2)

Run on 2026-11-30 from 06:47 on two Bun processes, `uptime` before the run:
`load averages: 4.19 5.40 6.00`. The prefill now appends through the provider itself, 64 at a time,
because an append no longer costs more as the profile grows. Raw results:
[`redis-load/layout-v3-bun.json`](redis-load/layout-v3-bun.json).

| Level                            | Partitions | Retained events | Receipts | Appends/s (target → achieved) | p50 ms | p95 ms | p99 ms |         Failures | Redis memory | Load avg before → after          |
| -------------------------------- | ---------: | --------------: | -------: | ----------------------------: | -----: | -----: | -----: | ---------------: | -----------: | -------------------------------- |
| rate-p10-r10-a10                 |         10 |             100 |        0 |                     10 → 10.1 |   10.6 |   17.4 |   19.1 |   0/200 (0.00 %) |       1.4 MB | 4.19 5.40 6.00 → 3.70 5.21 5.92  |
| rate-p10-r10-a50                 |         10 |             100 |        0 |                     50 → 50.1 |    8.5 |   14.1 |   17.3 |  0/1000 (0.00 %) |       1.5 MB | 3.70 5.21 5.92 → 3.46 5.03 5.83  |
| rate-p10-r10-a100                |         10 |             100 |        0 |                   100 → 100.1 |    4.3 |    8.6 |   11.9 |  0/2000 (0.00 %) |       1.5 MB | 3.46 5.03 5.83 → 2.90 4.80 5.73  |
| rate-p10-r10-a200                |         10 |             100 |        0 |                   200 → 200.1 |    2.5 |    4.4 |    7.1 |  0/4000 (0.00 %) |       1.4 MB | 2.90 4.80 5.73 → 3.18 4.75 5.69  |
| rate-p10-r10-a400                |         10 |             100 |        0 |                     400 → 400 |    1.6 |    4.2 |    6.5 |  0/8000 (0.00 %) |       1.5 MB | 3.18 4.75 5.69 → 4.13 4.86 5.71  |
| rate-p10-r10-a800                |         10 |             100 |        0 |                   800 → 799.9 |      1 |    2.9 |    5.7 | 0/16000 (0.00 %) |       1.5 MB | 4.13 4.86 5.71 → 3.94 4.76 5.64  |
| rate-p10-r10-a1600               |         10 |             100 |        0 |                 1600 → 1599.8 |    0.9 |    3.7 |    7.7 | 0/32000 (0.00 %) |       1.5 MB | 3.94 4.76 5.64 → 4.22 4.76 5.62  |
| retained-p10-r10-a50             |         10 |             100 |        0 |                     50 → 50.1 |    6.2 |   12.5 |   15.6 |  0/1000 (0.00 %) |       1.5 MB | 4.22 4.76 5.62 → 4.80 4.84 5.63  |
| retained-p10-r100-a50            |         10 |            1000 |        0 |                     50 → 50.1 |    5.9 |   12.5 |   18.4 |  0/1000 (0.00 %) |       1.8 MB | 4.80 4.84 5.63 → 4.60 4.79 5.59  |
| retained-p10-r1000-a50           |         10 |           10000 |        0 |                     50 → 50.1 |    5.8 |   12.5 |   17.5 |  0/1000 (0.00 %) |       4.7 MB | 4.60 4.79 5.59 → 4.47 4.75 5.56  |
| retained-p10-r10000-a50          |         10 |          100000 |        0 |                     50 → 50.1 |    7.5 |   16.5 |   25.5 |  0/1000 (0.00 %) |      34.4 MB | 4.47 4.75 5.56 → 5.29 4.99 5.60  |
| partitions-p10-r10-a50           |         10 |             100 |        0 |                     50 → 50.1 |     10 |   17.1 |   23.7 |  0/1000 (0.00 %) |       1.5 MB | 5.29 4.99 5.60 → 4.56 4.84 5.54  |
| partitions-p100-r10-a50          |        100 |            1000 |        0 |                     50 → 50.1 |    8.2 |   15.2 |   26.3 |  0/1000 (0.00 %) |       2.2 MB | 4.56 4.84 5.54 → 3.93 4.67 5.45  |
| partitions-p1000-r10-a50         |       1000 |           10000 |        0 |                     50 → 50.1 |    5.8 |   13.7 |   19.5 |  0/1000 (0.00 %) |       6.4 MB | 3.93 4.67 5.45 → 4.21 4.67 5.43  |
| partitions-p10000-r10-a50        |      10000 |          100000 |        0 |                     50 → 50.1 |    6.6 |   13.6 |   19.1 |  0/1000 (0.00 %) |      49.6 MB | 4.21 4.67 5.43 → 4.77 4.77 5.44  |
| receipts-p10-r10-a50-k0          |         10 |             100 |        0 |                     50 → 50.1 |    7.1 |   14.8 |   18.4 |  0/1000 (0.00 %) |       3.1 MB | 4.77 4.77 5.44 → 4.28 4.65 5.38  |
| receipts-p10-r10-a50-k10000      |         10 |             100 |    10000 |                       50 → 50 |    8.3 |   24.3 |   42.4 |  0/1000 (0.00 %) |      19.7 MB | 4.28 4.65 5.38 → 7.81 5.40 5.63  |
| receipts-p10-r10-a50-k100000     |         10 |             100 |   100000 |                     50 → 50.1 |    7.5 |   12.6 |   18.5 |  0/1000 (0.00 %) |     168.4 MB | 7.81 5.40 5.63 → 7.85 5.68 5.72  |
| combined-p1000-r100-a200-k100000 |       1000 |          100000 |   100000 |                   200 → 200.1 |    3.3 |      6 |     13 |  0/4000 (0.00 %) |     211.0 MB | 7.85 5.68 5.72 → 9.69 6.54 6.03  |
| combined-p1000-r100-a400-k100000 |       1000 |          100000 |   100000 |                     400 → 400 |    2.2 |      4 |    5.9 |  0/8000 (0.00 %) |     217.6 MB | 9.69 6.54 6.03 → 10.13 7.66 6.52 |
| combined-p1000-r100-a800-k100000 |       1000 |          100000 |   100000 |                     800 → 800 |    1.2 |    3.6 |    6.6 | 0/16000 (0.00 %) |     230.4 MB | 10.13 7.66 6.52 → 9.15 8.16 6.82 |

The combined sweep again on two Node 24 processes, from 07:04, `uptime` before the run:
`load averages: 3.40 5.19 5.81`. Raw results:
[`redis-load/layout-v3-node.json`](redis-load/layout-v3-node.json).

| Level                            | Appends/s (target → achieved) | p50 ms | p95 ms | p99 ms | Failures | Load avg before → after         |
| -------------------------------- | ----------------------------: | -----: | -----: | -----: | -------- | ------------------------------- |
| combined-p1000-r100-a200-k100000 |                     200 → 200 |    3.5 |      7 |    8.9 | 0/4000   | 3.61 5.21 5.82 → 4.18 5.19 5.78 |
| combined-p1000-r100-a400-k100000 |                   400 → 400.1 |    1.9 |    4.3 |    6.4 | 0/8000   | 4.18 5.19 5.78 → 2.98 4.70 5.56 |
| combined-p1000-r100-a800-k100000 |                     800 → 800 |    1.4 |      4 |    6.6 | 0/16000  | 2.98 4.70 5.56 → 3.27 4.51 5.44 |

No append failed at any level. The time of an append stays between 1 and 25 ms at p95 whatever
the profile holds: 10 000 partitions, 100 000 retained events in 10 partitions, or 100 000
receipts. It falls as the rate rises because the instances' connections stay warm. Redis memory is
what the profile retains, about 1.7 KB per receipt and 0.3 to 0.5 KB per event, so a deployment sizes Redis for
its retention and its receipts, not for its rate. The harness did not find the ceiling: at 1 600
appends per second on the base level, and 800 per second on the combined level, p95 stays under
6 ms.

### The figure Core promises

The highest measured level within the rule (p95 within 50 ms, under 0.1 % failures) is
`combined-p1000-r100-a800-k100000`: 800 appends per second over two instances, every append with an
idempotency key, across 1 000 partitions holding 100 000 retained events and 100 000 receipts (p95
3.6 ms on Bun and 4 ms on Node, no failures). Halved for margin, the Redis provider promises:

- **400 appends per second** over two instances on one Redis 7,
- across **500 active partitions** holding **50 000 retained events** and **50 000 idempotency
  receipts**,
- with the 95th percentile of an append within **50 ms** and under **0.1 %** of appends failing.

That meets D9: it covers keyed appends over their window and partitions in the hundreds, and the
single-dimension sweeps passed at the code's partition limit (10 000) and at 100 000 retained events.
The providers guide states this figure (6.3).

### Verification of 6.2

- `tests/conformance/redis-realtime-layout-checks.mjs`, run by the Redis conformance module on Bun
  and on Node: two instances append 200 events at once to 10 partitions and Redis runs exactly 200
  scripts (`INFO commandstats`), and a checkpoint from layout version 2 is a `provider-reset` gap.
- Both checks failed against the previous layout first (the source of commit d639b057d rebuilt into
  `dist`): `appendsDoNotRetry` counted 5 498 scripts for 200 appends, and `previousLayoutIsGap` read
  the old value and replayed without a gap. Both passed after the new source was restored and
  rebuilt.
- `RELKIT_TEST_DOCKER=1 bun test integrations/packages/redis/tests/runtime-conformance.test.ts`
  passed three times in a row against a fresh `redis:7-alpine` container: the cache suite, the 15
  realtime cases, both layout checks and the agent-state check, on Bun 1.3.10 and Node 24.22.2.
- On a Redis that already held thousands of keys from the load runs, the existing protocol check
  failed once: a single `SCAN … COUNT 100` found none of its keys. That check assumes a nearly empty
  database, which the conformance test's own container is; it is unrelated to the layout.

## 6.3: the providers guide

`apps/docs/content/docs/modules/realtime/providers.mdx` now describes layout version 3 key by key
("How Redis stores a profile"), as `realtime-layout.ts` defines it, says that state of the previous
layout is not read and becomes a `provider-reset` gap, and states the figure ("Measured load on
Redis"). The provider table row says "A Redis stream per partition, read by every gateway", which
is what the code does now.

Each number of the guide checked against this file:

| The guide says                                             | Evidence                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 400 appends per second, total                              | half of 800, `combined-p1000-r100-a800-k100000`                               |
| 500 active partitions                                      | half of 1 000                                                                 |
| 50 000 retained events                                     | half of 100 000 (1 000 partitions × 100)                                      |
| 50 000 idempotency records held                            | half of 100 000                                                               |
| p95 within 50 ms, under 0.1 % failures                     | the lead's rule (design, decision 6)                                          |
| highest level: p95 at most 4 ms, no failures, Bun and Node | 3.6 ms on Bun, 4 ms on Node, 0/16 000 failures on each                        |
| about 1.7 KB per idempotency record, 0.5 KB per event      | 168.4 MB for 100 000 records; 49.6 MB for 100 000 events in 10 000 partitions |

Verified with `bun scripts/user-text.ts`, `bun run generate:check` and `bun run check` in
`apps/docs` (Blume strict validation, repository links, search). `@relkit/docs` is private and not
versioned, so the guide has no changeset of its own; the `@relkit/redis` changeset of 6.2 describes
the change.
