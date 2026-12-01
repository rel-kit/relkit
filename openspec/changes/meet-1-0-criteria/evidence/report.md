# Evidence: meet-1-0-criteria

## Phase 1: Baseline (2026-12-02)

### 1.1 Budgets and the release-readiness benchmark job

**The six budgets** (`scripts/dev-loop-benchmark/budgets.ts`), judged by `scripts/check-dev-loop-budgets.ts`; the release-readiness job runs that check with `--advisory`, so a miss is a warning:

| Functions | Reload p95 (save to serving) | `relkit check` peak memory | Named by the 1.0 criteria |
| --------- | ---------------------------- | -------------------------- | ------------------------- |
| 10        | under 300 ms                 | at most 1 × `tsc`          | no                        |
| 100       | under 1000 ms                | at most 1 × `tsc`          | yes                       |
| 500       | under 2000 ms                | at most 1.5 × `tsc`        | no                        |

**The last three reports of the job on `main`** (job "Release readiness / Benchmark the development loop", artifact `dev-loop-benchmark-<run>-1`). Every host is GitHub's `ubuntu-24.04` image 20261122.23.1 with 4 CPUs and 16 GiB; the CPU model and cloud differ per run. Memory is `relkit check` peak / `tsc` peak in MiB.

| Created (UTC)    | Commit      | Run         | Host CPU (cloud)                  | p95 10 | p95 100 | p95 500 | Memory 10          | Memory 100         | Memory 500          |
| ---------------- | ----------- | ----------- | --------------------------------- | ------ | ------- | ------- | ------------------ | ------------------ | ------------------- |
| 2026-11-30 21:45 | `183dcab9c` | 46518601615 | Intel Xeon Platinum 8370C (Azure) | 1017   | 2010    | 7059    | 651 / 237 = 2.74 × | 771 / 329 = 2.34 × | 1174 / 666 = 1.76 × |
| 2026-11-30 22:02 | `6a9d3e2bc` | 46521689268 | AMD EPYC 9V45 (Azure)             | 670    | 1017    | 4338    | 660 / 211 = 3.12 × | 783 / 309 = 2.54 × | 1256 / 677 = 1.86 × |
| 2026-12-01 21:27 | `80562cb41` | 46748144519 | Intel Xeon 6975P-C (AWS)          | 706    | 1426    | 4152    | 649 / 237 = 2.74 × | 760 / 319 = 2.38 × | 1282 / 709 = 1.81 × |

`6a9d3e2bc` only versions the packages of `183dcab9c`, so the first two rows measure the same code 17 minutes apart: 2010 ms and 1017 ms.

**The spread between them.** Reload p95 at 100 functions ranges from 1017 to 2010 ms, a factor of 1.98; at 10 functions 1.52, at 500 functions 1.70. Memory is stable: `relkit check` peaks within 3 percent (760 to 783 MiB) and the ratio within 9 percent (2.34 to 2.54 ×) at 100 functions. Each of the three reports misses all six budgets; at 100 functions reload misses by 2 to 101 percent and memory is 2.3 to 2.5 times `tsc`.

**Why the reload spread is that large: the CPU model.** All 88 reports the job has kept (2026-11-06 to 2026-12-01, every branch, artifacts still within their 90 days) were read and grouped by the CPU the runner reported. The same 4-CPU runner label lands on seven CPU models:

| Runner CPU                | Reports | p95 100, median | min  | max  | p95 10, median | p95 500, median |
| ------------------------- | ------- | --------------- | ---- | ---- | -------------- | --------------- |
| AMD EPYC 7763             | 30      | 2046            | 1770 | 2481 | 1121           | 6282            |
| Intel Xeon 6975P-C        | 28      | 1357            | 1046 | 1509 | 773            | 4477            |
| AMD EPYC 9V74             | 16      | 1627            | 1254 | 2034 | 903            | 5582            |
| AMD EPYC 9V45             | 8       | 1178            | 1017 | 1518 | 714            | 4428            |
| Intel Xeon Platinum 8573C | 3       | 1902            | 1559 | 1997 | 1025           | 6069            |
| Intel Xeon Platinum 8370C | 2       | 2077            | 2010 | 2144 | 1104           | 7002            |
| Intel Xeon 6973P-C        | 1       | 1428            | 1428 | 1428 | 851            | 5360            |

The CPU model alone moves the median by a factor of 1.7, and within one model the spread between fastest and slowest is still 7 to 62 percent. The two GitHub figures the design quotes both come from EPYC 7763 runners: 1889 ms on 2026-11-06 (run 42300274079, the lead-review branch at `0.9.0` code) and 2414 ms on 2026-11-19 (run 44611423861, `main` at `b6dd9a058`), which the weekly metrics report of 2026-11-23 shows as 2415. So the rise is not explained by the CPU model; 1.2 traces it. Across all 88 reports, peak memory at 100 functions is 753 to 825 MiB for `relkit check` and 306 to 336 MiB for `tsc`, a ratio of 2.28 to 2.59.

Consequence for D2: a comparison "more than 15 percent worse than the same runner's previous value" would fail on noise when the two runs land on different CPU models, and can fail within one model. Phase 2 has to compare runs on the same CPU model, or the median of three runs, or widen the tolerance; the measured spread above is the input for task 2.5.

### 1.3 Which Docker limits are enforced

The probe `evidence/container-limits-probe.sh` starts containers with the proposed limits (`--cpus 4 --cpuset-cpus 0-3 --memory 8g --memory-swap 8g`, `--device-read-bps` and `--device-write-bps` of 100 MB/s on the device that holds Docker's data, a named volume), reads every limit back from the container's control group, and exercises it: eight busy loops for 5 s against `cpu.stat`, an allocation of 1.5 times a 512 MiB limit, 400 MiB direct, fsync'd and direct-read transfers on the volume with and without the rate limit, and a 1 GiB in-memory volume. It ran on the reference machine (M1 Pro, Docker Desktop 29.8.2, LinuxKit VM, cgroup v2) and on three GitHub `ubuntu-24.04` runners in one temporary workflow run (46749574691, removed again): Intel Xeon Platinum 8573C (Azure), Intel Xeon Platinum 8370C (Azure) and Intel Xeon 6975P-C (AWS). The raw output is in `evidence/container-limits/`.

| Limit                         | Read back from the control group             | Reference machine                                                    | GitHub runner (all three)                                     |
| ----------------------------- | -------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| CPU `--cpus 4`                | `cpu.max 400000 100000`                      | enforced: 3.95 effective CPUs                                        | enforced: 3.96 to 3.98                                        |
| CPU `--cpuset-cpus 0-3`       | `cpuset.cpus.effective 0-3`, `nproc` 4       | enforced, but 0-3 is every vCPU of the VM; macOS does not pin vCPUs  | enforced; the runner has 4 CPUs, so it is also every CPU      |
| Memory `--memory 8g`          | `memory.max 8589934592`                      | **read back but cannot bind: the VM has 7.72 GiB** (`MemTotal`)      | enforced; 15.3 to 15.6 GiB `MemTotal`                         |
| No swap `--memory-swap = mem` | `memory.swap.max 0`                          | enforced                                                             | enforced                                                      |
| Memory kill at the limit      | 512 MiB container allocating 768 MiB         | killed (137); 384 MiB control passes                                 | killed (137); control passes                                  |
| Disk 100 MB/s read and write  | `io.max <dev> rbps=104857600 wbps=104857600` | enforced: 106 direct write, 97 fsync'd write, 107 direct read (MB/s) | enforced: 108 to 109, 104 to 105, 106 to 107                  |
| Disk without the rate limit   | —                                            | 382 direct write, 96 fsync'd write, 1700 direct read                 | 194 to 589 direct write, 102 to 104 fsync'd, 244 to 4200 read |
| In-memory volume 1 GiB        | tmpfs of 1.0 G; writes charged as `shmem`    | enforced: stops at the size, 400 MiB charged to the container        | same                                                          |

Findings:

- Every limit is enforced on the GitHub runner. The disk device differs per cloud (`/dev/sda` on Azure, the device-mapper `/dev/dm-0` on AWS), so the container mode of task 2.1 has to find the device and cannot hard-code it.
- On the reference machine everything is enforced except memory above the VM's size: Docker Desktop gives its VM 4 CPUs and 7.72 GiB, so an 8 GiB limit is written to the control group and never reached. A run that reads `memory.max` back would call it enforced; the container mode must also compare it with `MemTotal`.
- Without a rate limit, direct I/O differs by a factor of 3 between runners and reads by a factor of 17; the 100 MB/s limit makes them equal. Fsync'd writes run at about 100 MB/s on every host even without a limit, so the limit does not slow the benchmark's normal writes on the runner.
- The in-memory fallback of the design's risks is not needed: the rate limit is enforced on both hosts.

**Decision on the limits** (recorded in `design.md`, open question 1): 4 CPUs pinned to 0-3, **6 GiB** of memory with no swap (not 8 GiB, which the reference machine cannot enforce), and the benchmark on a named volume limited to 100 MB/s for reads and writes. The benchmark's largest process tree peaks at 1.3 GiB (`relkit check` at 500 functions), and building the whole repository inside the container fits in 6 GiB (1.2). Decided by the lead under the owner's delegation, 2026-12-02, to revisit.

### 1.4 Core features and their tests on each runtime

The full table, one row per Core feature with the test files, the runner and the workflow job for Bun, Node 22 and Node 24, is in `evidence/core-coverage.md`, together with the test scripts no workflow runs and the surprises found. It was read from `.github/workflows/`, the root `package.json` and the scripts they call at `80562cb41`.

Counted strictly by D6 (provider conformance does not count for a runtime feature, unit tests without an application do not count, an application served in the test process does):

| Runtime | Core features without a qualifying test                                                                                                 | Count |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Bun     | Events, Jobs and schedules, Cache, Buckets, Railway deploy, Vercel deploy (Vercel serves Node only)                                     | 6     |
| Node 22 | Events, Jobs and schedules, Cache, Buckets, Better Auth, Built-in telemetry, `relkit mcp`, Docker deploy, Railway deploy, Vercel deploy | 10    |
| Node 24 | Events, Jobs and schedules, Cache, Buckets, Better Auth, Built-in telemetry, `relkit mcp`, Railway deploy, Vercel deploy                | 9     |

If provider conformance is allowed to stand in (Redis for Cache, the Postgres suites for Events and Jobs), the gaps are 2 on Bun, 7 on Node 22 and 6 on Node 24; even then the local jobs backend is tested by nothing CI runs.

What 1.4 found beyond the count, each checked against the files:

- **`bun x vitest` and `bun run test:graph` run Vitest on Node, not Bun.** The `vitest` bin starts with `#!/usr/bin/env node`, and `bun x` honours it unless `--bun` is passed. In `types-and-tests` no `setup-node` step runs, so those suites run on whatever Node the runner image has. The coverage table counts them as Node tests.
- **`test:packages`, `test:integration`, `test:runtime-rpc` and `test:restart` run in no workflow**, as the design says, and neither do about 25 other test scripts (all of `test:jobs:*`, `test:compiler` beyond three files, `test:inspector*`, `test:e2e`, `test:generator`, `test:examples`, `test:deployment`) or most package-owned suites. Of `tests/runtime-rpc`, `jobs-rpc`, `client-identity`, `native-todo-network`, `openapi-link-evaluation`, `rpc-websocket` and `engine/selected-dependencies*` never run.
- **The Railway and Vercel newcomer tests have never completed a run**: their schedules arrived on 2026-12-01 and every run so far was a skipped or `action_required` pull-request run. The generated deploy image is Node 24 only, so Docker and Railway cannot cover Node 22 without a second image.
- **On `main`, the candidate creation canary and `fresh-clone-typecheck` always skip**, because the job that decides whether they run exists only on pull requests. `creation-capability` runs on Bun only, and its comment that Node joins later is stale.

### 1.5 Durations of the suites

From the push run of CI on `main` at `80562cb41` (run 46748144519, 2026-12-01); jobs still running when it was read are taken from run 46521689268 at `6a9d3e2bc`. Per-step durations are in `evidence/core-coverage.md`, section 4.

| Job                                       | Bun                       | Node 22    | Node 24    |
| ----------------------------------------- | ------------------------- | ---------- | ---------- |
| `runtime-features` (all suites)           | 164 s                     | 202 s      | 169 s      |
| `runtime-http` (adapters, api suite)      | 121 s                     | 183 s      | 147 s      |
| `node-creation` npm / pnpm                | —                         | 121 / 83 s | 144 / 88 s |
| `types-and-tests` (Node unpinned)         | 153 s                     |            |            |
| `postgres-backend`                        | 51 s                      |            |            |
| `inspector-container`                     | 267 s                     |            |            |
| `docs-installations`                      | 872 s                     |            |            |
| `contributor-quickstart`                  | 1928 s                    |            |            |
| `release-readiness / mcp-inspector`       | (Node 24) 101 s           |            |            |
| `release-readiness / dev-loop-benchmark`  | 489 s                     |            |            |
| `release-readiness / creation-capability` | 353 to 670 s per template |            |            |

Every leg of the two three-runtime jobs stays far under the eight-minute limit of D8; the largest single suite is the LangChain and AI SDK adapters at 59 s on Node 22. The longest jobs are the contributor quickstart (32 min) and the documentation installations (15 min), neither of which runs per runtime.
