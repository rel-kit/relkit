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
