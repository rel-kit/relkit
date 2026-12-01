# Evidence: agent state on Redis under load (5.1 to 5.3)

The load test of design D10: two application instances on one Redis, updating agent state at
several levels of threads, messages per thread, concurrent runs and updates per second. It measures
the time and the failure rate of a state update. The raw results of each run are in
[`agent-state-load/`](agent-state-load).

## The harness

The harness of the realtime measurement (`integrations/packages/redis/tests/load/`, see
`archive/2026-11-30-measure-core-and-promote-realtime/evidence/redis-load.md`) runs this
measurement unchanged: `harness.mjs` starts a throwaway `redis:7.4.2-alpine` container (the pinned
image of the conformance test), empties Redis before each level, runs the workload's prefill in its
own process and then one process per instance; `worker.mjs` runs each instance's share of the rate
open-loop and times each operation from its scheduled start; `stats.mjs` computes nearest-rank
percentiles. This task added a workload and a runner:

| File                       | What it does                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-state-workload.mjs` | One operation is one state update of a running agent: `appendJournal` of one streamed event of about 200 bytes, as the content sink writes while a model turn streams. The prefill gives every thread one finished run holding the level's messages (about 300 characters each), then accepts and claims the level's concurrent runs, each on its own thread. Run `r` belongs to instance `r % 2`. |
| `run-agent-state.mjs`      | The levels as sweeps from a common base (10 threads of 10 messages, 4 concurrent runs, 50 updates per second), the Markdown table and the raw JSON.                                                                                                                                                                                                                                                |

Each run writes its updates in order, as the content sink awaits each append: an update scheduled
while its run's previous update is pending waits for it, and the wait counts in its time. So a run
that cannot keep up with its share of the rate shows it as time, then as failures. An operation fails
when it throws, takes more than 10 s, or finds 16 operations of its instance in flight. Each level
runs for 20 s on two Bun processes.

Run it with:

```bash
bun integrations/packages/redis/tests/load/run-agent-state.mjs --out results.json
```

Machine: Apple M1 Pro, 10 cores, 16 GB, Docker 29.8.2, Bun 1.3.10, Node 24.22.2. The load average
(1, 5 and 15 minutes, from `uptime`) is recorded before and after each level. The machine was not
idle: another workspace's test processes ran during every measurement and the load average stayed
between 4.5 and 16, so the numbers are conservative.

## Measurement 1: one JSON value per profile (layout version 1, before 5.2)

Run on 2026-12-01 from 05:43, `uptime` before the run: `load averages: 13.06 12.75 10.24`. The
previous layout was built from commit 8533e3007 (`git archive` of `integrations/packages/redis/src`,
compiled with `tsc` into a temporary folder) and loaded with `RELKIT_LOAD_REDIS_RUNTIME`, so both
layouts run the same workload. The prefill builds each thread with the shared agent-state operations
over an in-memory store and writes the profile's one value directly (`--prefill direct`), because
through the provider every update of that layout rewrites the whole value. Raw results:
[`agent-state-load/layout-v1.json`](agent-state-load/layout-v1.json).

| Level                         | Threads | Messages per thread | Concurrent runs | Updates/s (target → achieved) | p50 ms | p95 ms | p99 ms |               Failures | Redis memory | Load avg before → after               |
| ----------------------------- | ------: | ------------------: | --------------: | ----------------------------: | -----: | -----: | -----: | ---------------------: | -----------: | ------------------------------------- |
| rate-t10-m10-c4-u10           |      10 |                  10 |               4 |                     10 → 10.1 |   31.7 |   49.8 |   54.6 |         0/200 (0.00 %) |       2.7 MB | 13.06 12.75 10.24 → 12.23 12.56 10.25 |
| rate-t10-m10-c4-u50           |      10 |                  10 |               4 |                     50 → 29.7 |  575.8 | 2367.4 | 2982.9 |     357/1000 (35.70 %) |       4.3 MB | 12.23 12.56 10.25 → 12.60 12.62 10.32 |
| rate-t10-m10-c4-u100          |      10 |                  10 |               4 |                    100 → 30.9 |  837.9 | 2363.2 | 3146.1 |    1349/2000 (67.45 %) |       3.1 MB | 12.60 12.62 10.32 → 13.02 12.73 10.43 |
| rate-t10-m10-c4-u200          |      10 |                  10 |               4 |                    200 → 29.5 |  924.7 | 2396.9 | 2856.5 |    3352/4000 (83.80 %) |       4.3 MB | 13.02 12.73 10.43 → 15.60 13.38 10.72 |
| rate-t10-m10-c4-u400          |      10 |                  10 |               4 |                    400 → 34.7 |  943.4 | 1747.6 | 1962.7 |    7271/8000 (90.89 %) |       3.1 MB | 15.60 13.38 10.72 → 14.15 13.25 10.75 |
| rate-t10-m10-c4-u800          |      10 |                  10 |               4 |                    800 → 32.7 |  777.7 | 2343.3 | 2982.1 |  15308/16000 (95.67 %) |       4.3 MB | 14.15 13.25 10.75 → 24.05 15.65 11.67 |
| rate-t10-m10-c4-u1600         |      10 |                  10 |               4 |                   1600 → 42.2 | 1473.5 | 2496.3 | 2745.4 |  31068/32000 (97.09 %) |       4.2 MB | 24.05 15.65 11.67 → 19.93 15.39 11.69 |
| threads-t10-m10-c4-u50        |      10 |                  10 |               4 |                     50 → 45.7 |   40.9 |  941.2 |   1155 |       49/1000 (4.90 %) |       4.2 MB | 19.93 15.39 11.69 → 15.47 14.70 11.55 |
| threads-t100-m10-c4-u50       |     100 |                  10 |               4 |                     50 → 11.7 | 2170.1 | 6450.6 | 7258.8 |     731/1000 (73.10 %) |       6.5 MB | 15.47 14.70 11.55 → 13.44 14.28 11.47 |
| threads-t1000-m10-c4-u50      |    1000 |                  10 |               4 |                      50 → 0.5 | 6468.6 | 9803.6 | 9803.6 |     986/1000 (98.60 %) |      49.3 MB | 13.44 14.28 11.47 → 10.43 13.44 11.28 |
| threads-t10000-m10-c4-u50     |   10000 |                  10 |               4 |                        50 → 0 | 8976.7 | 8976.7 | 8976.7 |     999/1000 (99.90 %) |     961.3 MB | 10.43 13.44 11.28 → 8.13 12.57 11.05  |
| messages-t10-m10-c4-u50       |      10 |                  10 |               4 |                     50 → 45.9 |   42.6 |  911.8 | 1092.3 |       48/1000 (4.80 %) |       4.3 MB | 8.13 12.57 11.05 → 8.42 12.28 10.99   |
| messages-t10-m100-c4-u50      |      10 |                 100 |               4 |                     50 → 14.8 | 1823.8 |   4496 | 4867.1 |     679/1000 (67.90 %) |       8.8 MB | 8.42 12.28 10.99 → 9.05 12.20 10.99   |
| messages-t10-m1000-c4-u50     |      10 |                1000 |               4 |                      50 → 0.6 | 6964.5 | 9955.6 | 9955.6 |     983/1000 (98.30 %) |      85.3 MB | 9.05 12.20 10.99 → 8.04 11.59 10.81   |
| runs-t10-m10-c1-u50           |      10 |                  10 |               1 |                     50 → 49.1 |   36.6 |    278 |  642.3 |        4/1000 (0.40 %) |       4.3 MB | 8.04 11.59 10.81 → 7.40 11.20 10.69   |
| runs-t10-m10-c4-u50           |      10 |                  10 |               4 |                     50 → 46.2 |   46.7 | 1205.2 | 1684.7 |       47/1000 (4.70 %) |       3.5 MB | 7.40 11.20 10.69 → 7.78 11.01 10.63   |
| runs-t16-m10-c16-u50          |      16 |                  10 |              16 |                     50 → 32.5 |   50.3 |   2806 | 3921.8 |     315/1000 (31.50 %) |       5.0 MB | 7.78 11.01 10.63 → 8.22 10.84 10.58   |
| runs-t64-m10-c64-u50          |      64 |                  10 |              64 |                      50 → 5.5 | 2338.3 | 6087.8 | 8056.6 |     875/1000 (87.50 %) |       6.3 MB | 8.22 10.84 10.58 → 10.38 11.12 10.69  |
| runs-t100-m10-c100-u50        |     100 |                  10 |             100 |                      50 → 3.3 | 2052.6 | 6478.5 | 8422.6 |     924/1000 (92.40 %) |      10.1 MB | 10.38 11.12 10.69 → 11.50 11.36 10.79 |
| combined-t1000-m100-c100-u100 |    1000 |                 100 |             100 |                       100 → 0 |      – |      – |      – |   2000/2000 (100.00 %) |     801.3 MB | 11.50 11.36 10.79 → 9.85 10.95 10.66  |
| combined-t1000-m100-c100-u200 |    1000 |                 100 |             100 |                       200 → 0 |      – |      – |      – |   4000/4000 (100.00 %) |     481.3 MB | 9.85 10.95 10.66 → 8.15 10.46 10.49   |
| combined-t1000-m100-c100-u400 |    1000 |                 100 |             100 |                       400 → 0 |      – |      – |      – |   8000/8000 (100.00 %) |     801.3 MB | 8.15 10.46 10.49 → 7.79 10.03 10.33   |
| combined-t1000-m100-c100-u800 |    1000 |                 100 |             100 |                       800 → 0 |      – |      – |      – | 16000/16000 (100.00 %) |     801.3 MB | 7.79 10.03 10.33 → 11.59 10.50 10.47  |

The failures are updates refused because 16 were already in flight behind slow ones, the 5-second
compare-and-set deadline (`Redis RelKit state update timed out.`), and the harness timeout.

What the numbers show:

- **No level meets the rule.** The lowest level, 10 updates per second on 10 threads, has a p95 of
  49.8 ms; 50 per second fails 4.8 to 36 % of updates.
- **Every run on every thread contends for one key.** 16 concurrent runs fail 31.5 % of updates at
  50 per second; 100 runs, the application's limit (`activeRunsPerApplication`), fail 92 %.
- **The value grows with every thread and its history, and every update rewrites it.** 100 threads
  of 10 messages fail 73 %, 1 000 threads 98.6 %; 100 messages on each of 10 threads fail 68 %.
- **Receipts are never pruned on Redis.** The provider kept every run, control and continuation
  receipt in the value; only the filesystem store prunes expired ones.

The figure of a toy (10 updates per second on 10 threads, before halving) is not a promise Core
can make for agents, so the layout changes through task 5.2.

## 5.2: one key per thread (layout version 2)

`integrations/packages/redis/src/runtime/agent-state-layout.ts` describes the layout key by key:
every key of a profile shares the hash tag `{<profile>}`; `meta` holds the epoch; each thread is a
JSON value of its own; each receipt is a key of its own, and run, control and continuation receipts
expire with their window (`PXAT`); `owner:<scope>` lists a principal's threads for thread lists;
`counts` holds what admission checks count over every thread (active runs, pending controls, stored
bytes, and per principal its active runs and threads); and `notify:<thread>` is a short stream that
waiting readers of that thread block on.

The agent-state operations stay the ones the local provider runs (`relkit/providers-local`).
`agent-state-store.ts` gives each provider call a partial state: the thread and receipts the
request names and the fields of `counts` its checks read, loaded in one script. An operation that
reads anything else is stopped and run again with it loaded. An update writes back only what it
changed, in one script that commits only if the keys it read are unchanged; a count with a limit the
request carries is checked there as "stored count plus this update's increase within the limit", so
admissions do not retry against each other unless they would together exceed it. The four checks
that counted over every thread (`run-admission.ts`, `control-admission.ts`, `thread-create.ts` and the
state size) now call the counts of `aggregates.ts`, which add what a partial state reports for the
threads it did not load; the local store reports nothing and scans, as before. The application's
state-size limit counts the stored threads on Redis, not receipts, which expire on their own and
would otherwise leave the count growing.

The first instance that starts on a profile of layout version 1 moves it to version 2 under a lock,
keeping its epoch, threads, runs, claims and live receipts, and deletes the old value; the others
wait for `meta`.

### Verification of 5.2

- `tests/conformance/redis-agent-state-layout-checks.mjs`, run by the Redis conformance module on
  Bun and on Node (`runtime-conformance.test.ts`), checks four things: two instances run 16 agents on
  threads of their own and append 25 records to each at once, each run in order, and Redis runs at
  most two scripts per update (`INFO commandstats`); six runs accepted at once with room for four give
  exactly four and two `AGENT_PROVIDER_OVERLOADED`; a run receipt is a key that expires with its
  window; and a profile of layout version 1 keeps its epoch, claim and journal when two instances
  start on it.
- The concurrency check failed against the previous layout first: built from commit 8533e3007 as
  above, it ran 2 150 and 2 071 scripts on Bun and 2 145 and 2 257 on Node for 400 updates, against
  a bound of 800. Its first version fired each run's 25 updates at once, so updates raced on their
  own thread and the new layout retried too; the check was corrected to append in order, as a run
  does, and its count to scripts only, because `INFO commandstats` also counts the commands a script
  runs.
- `tests/agents/redis-agent-state-cases.test.ts` runs the 16 scenario files of the local provider
  (`packages/relkit/tests/providers-local/agent-state`) against the Redis provider, including the
  "restart" scenarios that open a second provider on the same state: 16 of 16 pass on Node and on
  Bun (`bun x --bun vitest`); against an unreachable Redis all 16 fail, which shows they reach Redis.
  CI runs it in the Redis conformance step on Bun and both Node versions.
- `RELKIT_TEST_DOCKER=1 bun test integrations/packages/redis/tests/runtime-conformance.test.ts`
  passed three times in a row against a fresh `redis:7.4.2-alpine` container on Bun 1.3.10 and Node
  24.22.2, and again after each later change to the store. The protocol check's single
  `SCAN … COUNT 100` (noted as fragile in change 1's evidence) found none of its keys once the Bun run
  left the new layout's keys behind; it now walks the cursor to its end.
- After the measurements the store and the test modules were split to the repository's 250-line limit
  (`agent-state-call.ts`, `-commit.ts`, `-partial.ts`, `-requests.ts`, `-wait.ts`, `-migration.ts`;
  `agent-state-runs.mjs`; `redis-agent-state-fixtures.mjs`) without changing their code; the
  conformance, the scenarios and a short load run of both prefills passed again on the split code.
- The local provider's suites (`packages/relkit/tests/providers-local/agent-state`,
  `agent-state-read-errors.test.ts`) pass unchanged: 26 tests.

Two faults that the first runs of measurement 2 found were fixed before it was taken:

- Every load read the whole `counts` hash, which holds two fields per principal: at 10 000 threads
  of their own principals each load returned 20 000 fields and the prefill timed out, and the
  combined level topped out near 330 updates per second. A load now reads the application's fields
  and the request principal's, and a field the call did not load stops the operation like a missing
  entry.
- Admissions compared the exact count they read, so concurrent `acceptRun` calls retried against
  every run that started or finished and the 1 000-thread prefill timed out. The limit check moved
  into the commit script, as described above.

## Measurement 2: one key per thread (layout version 2, after 5.2)

Run on 2026-12-01 from 06:35 on two Bun processes, `uptime` before the run:
`load averages: 6.66 7.90 9.77`. The prefill goes through the provider, 64 calls at a time. Raw
results: [`agent-state-load/layout-v2-bun.json`](agent-state-load/layout-v2-bun.json).

| Level                         | Threads | Messages per thread | Concurrent runs | Updates/s (target → achieved) | p50 ms | p95 ms | p99 ms |              Failures | Redis memory | Load avg before → after              |
| ----------------------------- | ------: | ------------------: | --------------: | ----------------------------: | -----: | -----: | -----: | --------------------: | -----------: | ------------------------------------ |
| rate-t10-m10-c4-u10           |      10 |                  10 |               4 |                     10 → 10.1 |    8.2 |   15.9 |   20.7 |        0/200 (0.00 %) |       1.7 MB | 6.66 7.90 9.77 → 5.29 7.50 9.58      |
| rate-t10-m10-c4-u50           |      10 |                  10 |               4 |                     50 → 50.1 |   11.4 |   18.4 |   23.5 |       0/1000 (0.00 %) |       2.4 MB | 5.29 7.50 9.58 → 5.02 7.26 9.44      |
| rate-t10-m10-c4-u100          |      10 |                  10 |               4 |                     100 → 100 |    8.6 |     14 |   17.9 |       0/2000 (0.00 %) |       3.4 MB | 5.02 7.26 9.44 → 4.51 6.99 9.29      |
| rate-t10-m10-c4-u200          |      10 |                  10 |               4 |                   200 → 188.9 |   10.9 |  210.9 |  244.1 |     180/4000 (4.50 %) |       5.2 MB | 4.51 6.99 9.29 → 4.72 6.88 9.19      |
| rate-t10-m10-c4-u400          |      10 |                  10 |               4 |                   400 → 216.9 |   95.5 |  361.6 |  432.4 |   3597/8000 (44.96 %) |       5.2 MB | 4.72 6.88 9.19 → 4.82 6.73 9.07      |
| rate-t10-m10-c4-u800          |      10 |                  10 |               4 |                   800 → 212.7 |  110.2 |  378.8 |  607.2 | 11634/16000 (72.71 %) |       5.2 MB | 4.82 6.73 9.07 → 5.50 6.76 9.03      |
| rate-t10-m10-c4-u1600         |      10 |                  10 |               4 |                  1600 → 187.8 |  608.8 | 1210.9 | 1572.9 | 27935/32000 (87.30 %) |       5.3 MB | 5.50 6.76 9.03 → 11.03 7.95 9.39     |
| threads-t10-m10-c4-u50        |      10 |                  10 |               4 |                     50 → 50.1 |   11.3 |   18.6 |     22 |       0/1000 (0.00 %) |       2.4 MB | 11.03 7.95 9.39 → 8.69 7.61 9.23     |
| threads-t100-m10-c4-u50       |     100 |                  10 |               4 |                     50 → 50.1 |   10.8 |   17.6 |   20.4 |       0/1000 (0.00 %) |       4.5 MB | 8.69 7.61 9.23 → 7.11 7.33 9.09      |
| threads-t1000-m10-c4-u50      |    1000 |                  10 |               4 |                     50 → 50.1 |   10.6 |   18.5 |   20.8 |       0/1000 (0.00 %) |      25.0 MB | 7.11 7.33 9.09 → 5.92 7.03 8.93      |
| threads-t10000-m10-c4-u50     |   10000 |                  10 |               4 |                     50 → 50.1 |    9.4 |   16.4 |   22.1 |       0/1000 (0.00 %) |     230.5 MB | 5.92 7.03 8.93 → 6.30 7.02 8.82      |
| messages-t10-m10-c4-u50       |      10 |                  10 |               4 |                     50 → 50.1 |   10.5 |   16.6 |   20.2 |       0/1000 (0.00 %) |       2.4 MB | 6.30 7.02 8.82 → 5.65 6.81 8.71      |
| messages-t10-m100-c4-u50      |      10 |                 100 |               4 |                     50 → 50.1 |   11.6 |   19.3 |   24.4 |       0/1000 (0.00 %) |       4.2 MB | 5.65 6.81 8.71 → 4.51 6.46 8.52      |
| messages-t10-m1000-c4-u50     |      10 |                1000 |               4 |                     50 → 49.9 |   58.6 |   77.6 |   85.1 |       0/1000 (0.00 %) |      19.7 MB | 4.51 6.46 8.52 → 7.31 6.97 8.49      |
| runs-t10-m10-c1-u50           |      10 |                  10 |               1 |                       50 → 50 |   18.1 |   41.1 |   49.5 |       0/1000 (0.00 %) |       3.7 MB | 7.31 6.97 8.49 → 7.67 7.07 8.49      |
| runs-t10-m10-c4-u50           |      10 |                  10 |               4 |                     50 → 50.1 |    9.7 |   17.2 |   22.2 |       0/1000 (0.00 %) |       2.7 MB | 7.67 7.07 8.49 → 6.59 6.86 8.38      |
| runs-t16-m10-c16-u50          |      16 |                  10 |              16 |                     50 → 50.1 |    7.5 |   14.7 |   19.1 |       0/1000 (0.00 %) |       2.7 MB | 6.59 6.86 8.38 → 5.69 6.63 8.26      |
| runs-t64-m10-c64-u50          |      64 |                  10 |              64 |                     50 → 50.1 |    6.6 |    9.4 |   12.8 |       0/1000 (0.00 %) |       3.7 MB | 5.69 6.63 8.26 → 5.24 6.48 8.16      |
| runs-t100-m10-c100-u50        |     100 |                  10 |             100 |                     50 → 50.1 |    6.9 |   15.9 |   21.4 |       0/1000 (0.00 %) |       4.8 MB | 5.24 6.48 8.16 → 4.51 6.22 8.03      |
| combined-t1000-m100-c100-u100 |    1000 |                 100 |             100 |                   100 → 100.1 |    7.3 |   12.7 |     18 |       0/2000 (0.00 %) |     166.8 MB | 4.51 6.22 8.03 → 7.24 6.95 8.08      |
| combined-t1000-m100-c100-u200 |    1000 |                 100 |             100 |                     200 → 200 |    5.5 |    9.7 |   12.7 |       0/4000 (0.00 %) |     166.6 MB | 7.24 6.95 8.08 → 9.70 8.15 8.40      |
| combined-t1000-m100-c100-u400 |    1000 |                 100 |             100 |                   400 → 399.2 |    8.5 |   23.6 |   54.4 |       0/8000 (0.00 %) |     169.8 MB | 9.70 8.15 8.40 → 16.00 11.70 9.79    |
| combined-t1000-m100-c100-u600 |    1000 |                 100 |             100 |                   600 → 420.1 |     73 |   88.7 |   95.4 |  3580/12000 (29.83 %) |     170.0 MB | 16.00 11.70 9.79 → 10.74 11.24 9.86  |
| combined-t1000-m100-c100-u800 |    1000 |                 100 |             100 |                   800 → 261.6 |  112.8 |  189.3 |  269.6 | 10747/16000 (67.17 %) |     168.4 MB | 10.74 11.24 9.86 → 16.12 12.67 10.61 |

The combined sweep again on two Node 24 processes, from 06:55, `uptime` before the run:
`load averages: 16.12 12.67 10.61`. Raw results:
[`agent-state-load/layout-v2-node.json`](agent-state-load/layout-v2-node.json).

| Level                         | Threads | Messages per thread | Concurrent runs | Updates/s (target → achieved) | p50 ms | p95 ms | p99 ms |             Failures | Redis memory | Load avg before → after               |
| ----------------------------- | ------: | ------------------: | --------------: | ----------------------------: | -----: | -----: | -----: | -------------------: | -----------: | ------------------------------------- |
| combined-t1000-m100-c100-u100 |    1000 |                 100 |             100 |                   100 → 100.1 |    8.8 |   13.5 |   15.9 |      0/2000 (0.00 %) |     166.8 MB | 16.12 12.67 10.61 → 14.86 14.18 11.73 |
| combined-t1000-m100-c100-u200 |    1000 |                 100 |             100 |                     200 → 200 |    5.8 |    9.9 |   14.1 |      0/4000 (0.00 %) |     166.8 MB | 14.86 14.18 11.73 → 7.69 12.08 11.23  |
| combined-t1000-m100-c100-u400 |    1000 |                 100 |             100 |                   400 → 399.5 |   14.4 |   43.5 |   61.2 |      3/8000 (0.04 %) |     169.8 MB | 7.69 12.08 11.23 → 11.57 12.47 11.55  |
| combined-t1000-m100-c100-u600 |    1000 |                 100 |             100 |                   600 → 271.9 |    113 |  152.1 |  171.8 | 6543/12000 (54.52 %) |     169.0 MB | 11.57 12.47 11.55 → 14.81 13.20 11.98 |
| combined-t1000-m100-c100-u800 |    1000 |                 100 |             100 |                   800 → 481.3 |   65.3 |   79.9 |   84.2 | 6350/16000 (39.69 %) |     170.0 MB | 14.81 13.20 11.98 → 13.34 14.22 12.73 |

Every failure in measurement 2 is an update refused because its instance already had 16 in flight;
no update timed out or hit a conflict it could not resolve. [`runs.log`](agent-state-load/runs.log)
records the start, end and load of each run, including the first attempt of measurement 2 that the
`counts` fault above stopped.

What the numbers show:

- **The number of threads and of concurrent runs no longer matters.** From 10 to 10 000 threads,
  and from 4 to 100 concurrent runs (the application's limit), p95 stays between 9 and 19 ms at 50
  updates per second. With one run, both instances write to it and its updates wait for each other:
  p95 41 ms.
- **A thread's own history does.** An update reads and rewrites its thread, journal included: p95 is
  19 ms at 100 messages per thread and 78 ms at 1 000.
- **One run writes about 25 to 50 updates per second.** 4 runs keep up with 100 updates per second
  (p95 14 ms) and fall behind at 200, because each run writes in order and an update takes 5 to
  15 ms.
- **The ceiling of the combined level is the instances' CPU, not Redis.** At 600 updates per second
  over 1 000 threads of 100 messages, each instance parses and rewrites about 300 threads of 90 KB a
  second and falls behind.
- Redis memory is what the threads hold: about 170 MB for 1 000 threads of 100 messages (about 1.7
  KB per message, counting its journal record) and 230 MB for 10 000 threads of 10 messages.

### The figure Core promises

The rule is the one the lead applied to realtime (design decision 6 of
`measure-core-and-promote-realtime`): the highest measured level whose p95 stays within 50 ms with
under 0.1 % of updates failing, halved for margin. The highest such level is
`combined-t1000-m100-c100-u400`: 400 updates per second over two instances, 100 runs at once on
threads of their own, across 1 000 threads holding 100 messages each (p95 23.6 ms and no failures on
Bun; p95 43.5 ms and 3 of 8 000 refused, 0.04 %, on Node). Halved, the Redis provider promises:

- **200 state updates per second** over two instances on one Redis 7,
- from **50 runs at once**, each writing at most **4 updates per second** on average,
- across **500 threads** holding **50 messages** each,
- with the 95th percentile of an update within **50 ms** and under **0.1 %** of updates failing.

The single-dimension sweeps passed well beyond it: 10 000 threads, 100 concurrent runs, and one run
writing 25 updates per second. A thread of 1 000 messages misses the bar (p95 78 ms), so the guide
says that an update's time grows with its thread's history. The measurement opens no reader: each
reader waiting for a thread holds a Redis connection of its own and reads the thread again on each of
its changes.

## 5.3: the threads and recovery guide

`apps/docs/content/docs/modules/ai/threads-recovery.mdx` has a section "Agent state on Redis" that
states the layout in one paragraph and the figure in a table. Each number checked against this file:

| The guide says                                     | Evidence                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| 200 state updates per second, total, two instances | half of 400, `combined-t1000-m100-c100-u400`                              |
| 50 runs at once                                    | half of 100                                                               |
| 4 updates per second per run, on average           | 200 updates over 50 runs                                                  |
| 500 threads                                        | half of 1 000                                                             |
| 50 messages per thread                             | half of 100                                                               |
| p95 within 50 ms, under 0.1 % failures             | the lead's rule                                                           |
| highest level: p95 at most 44 ms, Bun and Node     | 23.6 ms on Bun, 43.5 ms on Node; 0 and 3 of 8 000 refused                 |
| 10 000 threads and 100 concurrent runs at 50/s     | `threads-t10000-m10-c4-u50` p95 16.4 ms, `runs-t100-m10-c100-u50` 15.9 ms |
| 1 000 messages per thread: p95 78 ms               | `messages-t10-m1000-c4-u50` p95 77.6 ms                                   |
| about 1.7 KB of Redis memory per message           | 170 MB for 100 000 messages in `combined-t1000-m100-c100-u400`            |
