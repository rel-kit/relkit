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

### 1.2 The 100-function reload at `0.9.0` and at `main`

**On the reference machine, in the container: no regression.** Both commits were exported with `git archive` onto their own named Docker volume, installed and built inside a Linux container (Node 24.11.1 and Bun 1.3.10, linux/arm64) with the limits of 1.3 (4 CPUs pinned to 0-3, 6 GiB, no swap), and measured with `bun scripts/benchmark-dev-loop.ts --sizes 100`, alternating between the commits. The benchmark scripts are identical at both commits. Each run started only when the host's 1-minute load was below 4. Reports: `evidence/reload-baseline/reference-machine/`.

| Run | Commit     | Host load before (1, 5, 15 min) | p95           | Median    | Save 1 | Save 2 | Median of saves 4 to 20 |
| --- | ---------- | ------------------------------- | ------------- | --------- | ------ | ------ | ----------------------- |
| 1   | `0.9.0`    | 3.59 9.62 11.81                 | 1058          | 880       | 1484   | 981    | 869                     |
| 1   | `main`     | 3.72 7.64 10.43                 | 982           | 801       | 1169   | 982    | 793                     |
| 2   | `0.9.0`    | 3.70 7.27 10.20                 | 931           | 822       | 931    | 1008   | 815                     |
| 2   | `main`     | 3.35 6.85 9.94                  | 864           | 791       | 1087   | 864    | 787                     |
| 3   | `0.9.0`    | 3.12 6.51 9.73                  | 862           | 801       | 1001   | 860    | 800                     |
| 3   | `main`     | 3.11 6.19 9.50                  | 935           | 804       | 1118   | 935    | 803                     |
|     | **median** |                                 | **931 / 935** | 822 / 801 |        |        |                         |

`main` is the merge of `promote-agent-adapters` (`80562cb41`). Median p95: 931 ms at `0.9.0` and 935 ms at `main`, inside the spread of either. Both are under the 1000 ms budget in this container. Two more runs each with the container limited to 2 CPUs (`reference-machine-2cpu/`) also show no difference: p95 1331 and 1304 ms against 1372 and 1185 ms.

**On the GitHub runner: a regression, in the first saves after start only.** The reference machine did not explain the rise on the runner, so both commits were measured on the same runner, interleaved, three times each, on three runners (temporary workflow run 46753598179, removed again; reports in `github-runner/`):

| Runner CPU         | p95 at `0.9.0` | p95 at `main` | Save 2, `0.9.0` | Save 2, `main` | Saves 4 to 20, both |
| ------------------ | -------------- | ------------- | --------------- | -------------- | ------------------- |
| AMD EPYC 7763      | 2065 to 2083   | 2401 to 2776  | 1928 to 2080    | 2401 to 2776   | 1815 to 1903        |
| AMD EPYC 7763      | 1719 to 1770   | 2209 to 2374  | 1568 to 1770    | 2209 to 2374   | 1594 to 1675        |
| Intel Xeon 6975P-C | 1048 to 1182   | 1281 to 1431  | 1047 to 1182    | 1281 to 1431   | 985 to 1020         |

Every `main` run is slower than every `0.9.0` run on the same runner, and the median p95 is 19, 32 and 22 percent higher (2474 against 2080, 2299 against 1737, 1354 against 1106 ms), and the steady state (the median of saves 4 to 20) is the same at both commits. The difference is the second save, which now takes about as long as the first. With 20 saves, the p95 is the second-slowest save, so the benchmark's p95 is the cost of the second save after start.

**Bisect.** The first-parent commits of `main` that change runtime code were measured on one runner each, interleaved, three runs per commit, three runners (run 46758378394; `github-bisect/`): `0.9.0`, `28d957451` (#207, the audit findings), `8c92d2f9c` (#210), `183dcab9c` (#219) and `80562cb41` (#222). Median p95 per runner:

| Runner CPU         | `0.9.0` | `28d957451` | `8c92d2f9c` | `183dcab9c` | `80562cb41` |
| ------------------ | ------- | ----------- | ----------- | ----------- | ----------- |
| Intel Xeon 6975P-C | 1174    | 1144        | 1400        | 1357        | 1411        |
| Intel Xeon 6975P-C | 1126    | 1355        | 1431        | 1310        | 1308        |
| Intel Xeon 6975P-C | 1104    | 1374        | 1326        | 1326        | 1295        |

The rise enters with `28d957451` on two runners. On the first runner one of its three runs is high (1078, 1144 and 1331 ms), which fits a cost that depends on timing. The historical reports of 1.1 agree: on EPYC 7763 runners the job measured 1770 to 1936 ms until 2026-11-10 and mostly 2157 to 2481 ms from 2026-11-15, when #207 merged.

**Cause: the type-check watch restarts its checker.** #207 changed `packages/cli/src/dev-reload/typecheck-watch.ts`: when a source file was saved during the checker's first pass, that pass is discarded and the `tsc --watch` process is killed and started again, up to twice (`STALE_RESTARTS = 2`, with `sourceSavedSince` in `typecheck-stale.ts`). The watch is acquired right after the dev session serves (`dev-command-session.ts`), and the benchmark saves 150 ms after the first response, so the first pass is always stale. Each restart is a cold full check of the project on the same 4 CPUs while the second save reloads. Two checks:

- **The restart fires in the benchmark.** In the container, during a 5-save run, `main` started the checker three times (its JavaScript launcher and its native process each time) and `0.9.0` once.
- **Without the restarts the regression is gone.** Main, main built with `STALE_RESTARTS = 0`, main with the watch switched off (`RELKIT_DEV_TYPECHECK=0`) and `0.9.0` were measured interleaved, three runs each, on three runners (run 46766124304; `github-cause/`). Median p95:

| Runner CPU         | `0.9.0` | `main` | `main`, no stale restarts | `main`, no type-check watch |
| ------------------ | ------- | ------ | ------------------------- | --------------------------- |
| Intel Xeon 6975P-C | 1083    | 1315   | 1017                      | 955                         |
| AMD EPYC 9V74      | 1265    | 1569   | 1273                      | 1186                        |
| AMD EPYC 9V45      | 1087    | 1329   | 1072                      | 1031                        |

Without the restarts, `main` is back within the spread of `0.9.0` on every runner. The watch itself still costs 50 to 90 ms of p95 at both commits, because its first pass overlaps the first saves.

**Decision.** The rise on the runner is a regression, from the stale restarts of the type-check watch in `28d957451`, and not noise; the steady-state reload has not changed since `0.9.0`. It is fixed in task 3.1. A fix has to keep what the restart was added for, a file saved during the first pass being checked, without a cold full pass during the next save; for example, touching the files saved since the pass started so that the running watch re-checks them incrementally, or restarting only after the reloads are idle. The reference machine does not show the regression, because there the first pass and its restarts finish within the first save. For phase 2 and 3 this also means the benchmark's p95 of 20 saves measures the second save after start, not a steady-state save.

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

## Phase 2: The reference container (2026-12-02)

Reports and logs are in `evidence/reference-container/`. Every directory holds the measurement reports as the container mode wrote them; `check-dev-loop-budgets.ts --report <report.json>` reprints and re-judges each.

### 2.1 The container definition and `--container`

`scripts/dev-loop-benchmark/Dockerfile` (Node 24.11.1 on Debian bookworm, pinned by the digest of its multi-platform index, Bun 1.3.10) and `bun scripts/benchmark-dev-loop.ts --container` (`container-mode.ts`, `container-docker.ts`, `container-limits.ts`): it builds the image, copies the checkout's tracked files onto a named volume, installs, builds and warms the caches there, finds the disk under the volume from inside a container, and runs each measurement with `--cpus 4 --cpuset-cpus 0-3 --memory 6 GiB --memory-swap 6 GiB` and 100 MiB/s reads and writes on that disk. Inside, the benchmark reads its limits back from its own control group and writes them into its report.

Read back on every host that ran it (each report's `runs[].readback`):

| Host                                    | Disk found     | `cpu.max`       | `cpuset.cpus.effective` | `memory.max` | Kernel `MemTotal` | `memory.swap.max` | `io.max` on that disk        |
| --------------------------------------- | -------------- | --------------- | ----------------------- | ------------ | ----------------- | ----------------- | ---------------------------- |
| Reference machine (Docker Desktop's VM) | `/dev/vda`     | `400000 100000` | `0-3`                   | 6442450944   | 7.72 GiB          | 0                 | `254:0` rbps, wbps 100 MiB/s |
| GitHub, AWS, Intel Xeon 6975P-C         | `/dev/dm-0`    | `400000 100000` | `0-3`                   | 6442450944   | 15.3 GiB          | 0                 | `252:0` rbps, wbps 100 MiB/s |
| GitHub, Azure, AMD EPYC 7763 and 9V74   | `/dev/sda`     | `400000 100000` | `0-3`                   | 6442450944   | 15.6 GiB          | 0                 | `8:0` rbps, wbps 100 MiB/s   |
| GitHub, Azure, AMD EPYC 9V45            | `/dev/nvme0n1` | `400000 100000` | `0-3`                   | 6442450944   | 15.6 GiB          | 0                 | rbps, wbps 100 MiB/s         |

The volume sits on a partition on Docker Desktop (`254:1`), and `io.max` names the whole disk (`254:0`); the mode resolves the partition to its disk, so it found the right device on four kinds of disk without a privileged container. `unenforced-limits-probe.txt` starts two containers with other limits on the reference machine and shows that the readback names each limit that was not applied (8 GiB, 2 CPUs on `0-1`, swap allowed, the disk limit missing or at another rate).

### 2.2 Invalid runs, and the budget check that refuses them

A run is invalid, and the budget check (`check-dev-loop-budgets.ts`) refuses the whole measurement, also with `--advisory`, when:

- a limit was not read back as enforced, including a memory limit at or above the kernel's own memory (the 8 GiB case of 1.3);
- the 1-minute load per CPU was above 0.5 before the run, on the machine or on Docker's VM; the run first waits up to 10 minutes for it to fall;
- during the run, other work used more than 0.2 CPUs per CPU of the machine on average, or the machine swapped out more than 256 MiB;
- the memory sampler paused for more than 1 second;
- the measurement has fewer than three runs, or is not a container measurement at all.

The check recomputes all of this from the raw runs and does not trust a stored verdict. Fixtures and tests: `scripts/tests/dev-loop-container-limits.test.ts` (each limit, the disk resolution, both load rules) and `scripts/tests/dev-loop-container.test.ts` (refusal of an unenforced limit, a busy start, other work during a run, a paused sampler, a native report and two runs). The refusal, the median and the comparison were each broken on purpose once, and their tests failed.

Three rules were added after measurements showed the first version was not enough:

- **Other work during a run.** On the reference machine, another project's Rust build (`cargo nextest`, `rustc`) started during run 3 of a measurement whose start was quiet: that run's 100-function p95 was 2201 ms against 640 and 1051 ms, and the host swapped out 945 MiB during it. The run now records the machine's busy CPU time minus the container's own (`cpu.stat`) and the machine's swap-outs.
- **The memory sampler paused.** In 33 of the 264 native release-readiness measurements since 2026-11-06 (11 at 100 functions, 22 at 500) and in 6 of the first 27 container runs, `relkit check` was recorded as taking 150 to 340 seconds instead of 5 to 15. The process list during one such stall showed that `relkit check` had exited after 12 s and no process held its output; a trace of the benchmark showed `child.exited` resolving on time while the sampler's `await Bun.sleep(20)` did not wake for 155 s, as other timers kept firing. The sampler, which called `spawnSync("ps")` and then awaited `Bun.sleep`, now runs on an interval timer and records its longest gap: in 21 checks after the change the longest gap was 69 ms and no check stalled, against one stall in every two or three sequences before. The judged values were not affected by the stall (it came after the measured command had exited), only the recorded duration of `relkit check`.
- **Warm caches.** Bun's runtime transpiler cache lived in each container's own filesystem, so the first `relkit check` in every container transpiled the CLI again and peaked 140 MiB higher (905 against 765 MiB at 100 functions; with the cache switched off, every check peaked near 900 MiB). The cache, and Node's compile cache, now live on the volume and are warmed by one short run while the volume is prepared. The 10-function check, which came first in each run, fell from about 780 to about 645 MiB.

### 2.3 Three runs, judged by the median

`scripts/tests/dev-loop-container.test.ts` builds a measurement of three runs with p95 940, 1210 and 960 ms at 100 functions: the budget holds on the median 960 ms, the check prints all three runs, and it recomputes the median from the runs when the stored one is removed; with 940, 1210 and 1005 ms it reports 1005 ms as missed.

**On the reference machine no valid measurement could be taken on 2026-12-02**, because another project was building on it all evening, and the rules above did what they are for:

| Measurement (`evidence/reference-container/`) | Run 1 p95 10 / 100 / 500 | Run 2             | Run 3             | Verdict                                                              |
| --------------------------------------------- | ------------------------ | ----------------- | ----------------- | -------------------------------------------------------------------- |
| `reference-machine-1-before-fixes`            | 579 / 916 / 3146         | 574 / 925 / 3023  | 993 / 2212 / 3755 | before the activity rule; run 3 is the Rust build of 2.2             |
| `reference-machine-2`                         | 510 / 988 / 3149         | 496 / 994 / 3212  | 444 / 982 / 4379  | invalid: other work used 3.11 CPUs during run 3                      |
| `reference-machine-3`                         | 532 / 1657 / 3343        | 570 / 1363 / 9470 | 953 / 1773 / 3075 | invalid: runs 2 and 3 (3.94 and 3.04 CPUs, 1588 MiB swapped, load 9) |

The quiet runs agree with each other and with 1.2: 916, 925, 988 and 994 ms at 100 functions, against 931 and 935 ms in 1.2. Their median is **956 ms**, under the 1000 ms budget, but it is not a valid measurement of three runs and is not recorded as one; phase 3 (3.2) measures on a quiet reference machine.

**On GitHub runners the measurement is valid**: the job's own steps (2.4) on three runners, each run started under 0.5 load per CPU, other work at 0.02 to 0.05 CPUs, no swap-out, the longest sampling gap 42 ms (`evidence/reference-container/github-runner/`):

| Runner CPU         | p95 at 100 functions, three runs | **Median** | `relkit check` at 100, median | 10 / 500 functions, median |
| ------------------ | -------------------------------- | ---------- | ----------------------------- | -------------------------- |
| Intel Xeon 6975P-C | 1374, 1110, 1379                 | **1375**   | 780 MiB (2.47 × `tsc`)        | 734 / 4441                 |
| Intel Xeon 6975P-C | 1405, 1407, 1311                 | **1405**   | 766 MiB (2.46 × `tsc`)        | 736 / 4376                 |
| AMD EPYC 9V74      | 2004, 1917, 1978                 | **1979**   | 769 MiB (2.45 × `tsc`)        | 970 / 6750                 |

The 100-function budget is missed on every runner, which is advisory, as before. The runner's median is 1.4 to 2.1 times the reference machine's quiet runs, as the CPU models of 1.1 predict.

### 2.4 The release-readiness job

The `dev-loop-benchmark` job of `release-readiness.yml` now tests the judging, measures this commit and the previous release in the container on one runner (three runs each, alternating), uploads both reports and the page, and runs `check-dev-loop-budgets.ts --advisory --report … --previous …`: the budgets stay advisory, and an invalid measurement or a regression fails the job. The job was verified with a temporary workflow that ran its steps on three runners and failed unless they were identical to the job's (runs 46774903540, 46782910559 and 46791004978; removed again). Each uploaded report names the runner image (`github-actions ubuntu24 20261129.29.1`), the CPU model, the Docker engine (28.0.4), the image ID built on that runner, and in every run the limits read back from the control group (the table in 2.1), and the gate printed them from the report. The page artifact was built from the same report.

### 2.5 The regression check against the previous release

`release-comparison.ts`: the median 100-function reload p95 and the median `relkit check` peak of this commit are compared with the previous release's from the same job; more than 15 percent above fails, and reports from different CPUs are refused. Tests (`dev-loop-container.test.ts`): it fails on the same-runner runs of 1.2 with 250 ms injected into every save (+19.8 %), on the stale-restart regression of 1.2 (+24.1 %) and on a 920 MiB check; it passes on the same-runner spread of identical code that 1.2 measured (+4.0 % between `183dcab9c` and `80562cb41` on one Xeon 6975P-C runner; one run of three 12 % above the release's median on an EPYC 9V45 runner), and it refuses to compare the two runners of 1.1 that measured the same code at 2010 and 1017 ms.

The spread recorded in 1.1 is between runners, up to a factor of 1.98 for the same code; measuring both commits in one job on one runner removes it. Measured on GitHub: on six runners in runs 46782910559 and 46791004978, this commit against `v0.10.0` changed the median 100-function reload by −4.5, −1.1, +0.5, +0.5, +2.7 and +7.9 percent and the median check peak by −4.2 to +2.3 percent, all within the 15 percent (run 46782910559 predates the sampler fix, so its reports are refused for having no sampling gaps; the comparison itself is the same).

The first version measured the release at 100 functions only, so its `relkit check` was the first in its container while this commit's came after the 10-function size; that put the release 120 MiB higher (about 900 against 775 MiB) and would have hidden a memory regression of that size. Both now run the same sizes in the same order.

### Findings for phase 3

- **The reference machine must be quiet.** On 2026-12-02 another project's builds made two of three measurements invalid. Run 1 of `reference-machine-3` passed every rule (1.70 CPUs of other work, limit 2.0) and still measured 1657 ms at 100 functions against 916 to 994 ms in quiet runs, so the average over a run misses short bursts on a 10-core machine whose four vCPUs compete with them. Phase 3 should measure with nothing else running and consider a lower limit for the reference machine (quiet runs used 0.66 to 1.42 CPUs of other work).
- **Docker Desktop's resource saver** stopped its VM at 00:00:04 UTC and started it again for the next command; a measurement after an idle period starts on a cold VM. The warm-up run while the volume is prepared covers the caches on the volume, not the VM's page cache.
- **The 100-function p95 on GitHub runners** is 1.1 to 2.4 s in the container depending on the CPU model and the neighbours, as in 1.1; the comparison is made on one runner because of this.
- **A prepared volume takes 3.5 GB** of Docker's disk; two at once (this commit and the release) need 7 GB. On the reference machine a full Docker disk made one preparation fail with `ENOSPC` after test volumes had accumulated; failures now show the command's output.

## Phase 3: Reload at 100 functions (2026-12-02)

### 3.1 The regression is fixed

**Fix** (`packages/cli/src/dev-reload/typecheck-watch.ts`, `typecheck-stale.ts`). The type-check watch no longer kills and restarts `tsc --watch` as soon as a file was saved during its first pass. That pass is still not reported. The files saved during it are listed. A file saved again after the pass ended is left to the running checker, which watches it by then and checks it in its next pass. For the others the checker is started again (at most twice, as before), but only once no pass has run for 2 seconds, so its cold pass never runs beside the reloads of the first saves. In the benchmark the edited handler is saved every 150 ms, so the checker starts once, as at `0.9.0`.

**Test** (`packages/cli/tests/dev-reload/typecheck-watch-stale.test.ts`, with a stand-in `tsgo` whose first pass takes 400 ms). A file saved during the first pass and again after it starts no new checker: 1 start, against 3 with the code before the fix. A file saved only during the first pass gets a second checker only after the quiet interval: 1 start 1.4 s after the save and 2 starts later, one reported pass. Both tests fail on the code before the fix (3 and 2 starts where 1 was expected).

**Measured** on GitHub runners in the reference container, this commit beside a baseline on the same runner, three runs each, alternating, every run valid (temporary workflow run 46796988805, removed again; reports in `evidence/reload-100/github-runner/`). Median p95 at 100 functions:

| Runner CPU                | Fix  | Baseline                            | Change  | Saves 4 to 20, fix |
| ------------------------- | ---- | ----------------------------------- | ------- | ------------------ |
| Intel Xeon 6975P-C        | 1056 | 1085 at `v0.9.0`                    | −2.7 %  | 873 to 1040        |
| Intel Xeon Platinum 8573C | 1476 | 1540 at `v0.9.0`                    | −4.2 %  | —                  |
| AMD EPYC 7763             | 1708 | 1776 at `v0.9.0`                    | −3.8 %  | —                  |
| Intel Xeon 6975P-C        | 1138 | 1400 at `11ce2542c`, before the fix | −18.7 % | —                  |

The fix is back within the spread of `0.9.0` on all three CPU models, and 19 percent faster than the commit before it on the same runner. `relkit check` peak memory is unchanged (−1.2 to +3.3 %).

### 3.2 The 100-function reload in the container

The owner decided (`design.md`, decisions of phase 3) that the 1000 ms budget is judged on the reference machine in the container, measured while it is quiet; the GitHub runner is the same-runner regression check of 2.5, not the budget's judge. Three measurements were taken on the reference machine, three runs each at 100 functions (`evidence/reload-100/`):

| Measurement                           | Runs (p95, ms)   | Median   | Other work during the runs (CPUs, limit 2.0) | Verdict                                                                |
| ------------------------------------- | ---------------- | -------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `reference-machine-invalid`           | 1074, 976, 919   | —        | run 3: 4.44, 957 MiB swapped out             | invalid by the run rules                                               |
| `reference-machine-beside-rust-build` | 1001, 1052, 1056 | 1052     | 0.95, 1.84, 1.49                             | valid by the run rules, taken while the other project's Rust build ran |
| **`reference-machine-quiet`**         | 956, 1067, 1038  | **1038** | 1.23, 1.74, 1.39                             | **valid, quiet: judges 3.2**                                           |

**3.2 is judged on the quiet measurement only**, because the owner's decision is a quiet reference machine, and the run rules alone do not make a machine quiet: phase 2 found a run that passed them beside a build and was still twice as slow, and the second measurement here passed them while four `rustc` processes ran. The quiet measurement started after the other project's build had stopped (no `rustc` or `cargo` process, 1-minute load under 3). Even so, the host's load was 4.5 to 4.8 before each run, from Docker Desktop's VM, the browser and the other sessions on the machine. **Its median p95 is 1038 ms, 3.8 percent above the 1000 ms budget**, so 3.3 applies. As in phase 1, the p95 of 20 saves is the first or second save after start: the steady saves (4 to 20) measured 754 to 1066 ms, mostly 800 to 900 ms.

**On GitHub runners** the median p95 after the fix is 1056 to 1708 ms by CPU model (table of 3.1). That is a finding; the runner does not judge the budget.

### 3.3 Profile of a save, and the decision it needs

A save of the 100-function app was profiled in the reference container on the reference machine (4 CPUs pinned, 6 GiB, no swap; no disk limit, which only the measured runs need), in the benchmark's shape: a save every 150 ms, the route polled until it serves the new revision. The times come from temporary marks in the built CLI, the check worker's Effect spans and a Bun CPU profile of the worker. None of this was committed; the summary of the profile is in `evidence/reload-100/worker-cpu-profile.txt`. A steady save (saves 4 to 8) served after about 800 ms:

| Cost                                                                                             | ms  | Share | Whole graph?    |
| ------------------------------------------------------------------------------------------------ | --- | ----- | --------------- |
| Watcher quiet window (75 ms), detection, the first new response                                  | 125 | 16 %  | no              |
| Reading the 213 sources and the import preflight (AST prefilter of every source)                 | 75  | 9 %   | yes, per source |
| Warm evaluation: the evaluator child re-imports the 12 affected modules                          | 105 | 13 %  | partly          |
| Descriptor extraction (`extractDescriptors`)                                                     | 65  | 8 %   | yes             |
| `normalizeCompilation`, including schema projections and their JSON validation and serialization | 250 | 31 %  | yes             |
| Registries, the result, IPC to the CLI                                                           | 25  | 3 %   | yes             |
| Server: import the changed modules                                                               | 35  | 4 %   | no              |
| Server: read and parse the whole graph                                                           | 42  | 5 %   | yes             |
| Server: rebuild the whole registry (`createRegistry`)                                            | 46  | 6 %   | yes             |
| IPC to the server, writing the outputs, the reply                                                | 30  | 4 %   | no              |

Two candidates of D4 were checked and are not costs. **The polling requests:** each `GET /f0` takes 35 to 90 ms in the development server, but polling every 100 ms instead of every 5 ms left the save times unchanged (870, 935, 804, 805 ms against 988, 890, 816, 806 ms). **The transfer of generated outputs:** writing them beside the server took 1 to 4 ms, and comparing the new check with the serving one took under 3 ms.

**Conclusion before the owner's decision: the work stopped here.** About 60 percent of a save is work over the whole graph, repeated on every save however little changed: extraction, normalization, writing, reading and parsing the graph, and rebuilding the registry. Of the rest, the watcher's quiet window is a non-goal, and importing the changed modules and the IPC are needed. The reference machine needs 3.8 percent off its quiet median (about 40 ms). The GitHub runners would need 6, 32 and 42 percent. The only candidate of that size that is not whole-graph work is reading and prefiltering every source on every save (75 ms). Doing only the changed ones means carrying source facts from one check to the next, which is the start of incremental compilation. So, as task 3.3 says, the profile is recorded and the decision is the owner's (`design.md`, open question 4): bring that first step of incremental compilation into this change, or change the reference limits or the budget's sample. The p95 of 20 saves measures the second save after start.

**The owner's decision and the cut (2026-12-02).** The owner decided to close the gap by caching per-content work in normalization, without carrying source facts across checks. Commit `b28ba2e06` caches the JSON validation of each schema snapshot by the content hash the evaluator already attaches (`contractHash`, a SHA-256 of the serialized projections, the validator source and the library version) and the direction. An unchanged schema reuses its verdict, a changed one has a new hash and is validated again, and a snapshot without a hash is always validated (`packages/cli/tests/compiler/schema-snapshot-cache.test.ts`). The cache lives as long as the process: one `relkit check`, or one `relkit dev` session's warm checker.

- **Effect on one save:** in the reference container, the check worker was driven with 15 saves of the 100-function app, with the old and new builds alternated four times. The median check went from 496 to 469 ms (−27 ms, −5.4 %), with the host at a load of about 12. In a CPU profile of the new build the JSON validation no longer appears.
- **No second cut of that size:** what remains in normalization that serializes content is spread over generating the whole outputs (OpenAPI, the client contract, the registry fingerprints), 1 to 3 ms each per check.

**Final measurement on the quiet reference machine** at `b28ba2e06` (`evidence/reload-100/reference-machine-quiet-schema-cache.json`, valid; no `rustc` running; load 3.6 to 3.8 before each run; other work 0.97 to 1.75 CPUs; nothing swapped out):

| Run    | p95 (ms) | Saves 3 to 20 (ms) |
| ------ | -------- | ------------------ |
| 1      | 1065     | 770 to 952         |
| 2      | 885      | 745 to 885         |
| 3      | 931      | 735 to 920         |
| Median | **931**  |                    |

**The median p95, 931 ms, is under the 1000 ms budget, so 3.3 is done.** The drop from 1038 ms is larger than the cache's measured 27 ms. The rest is spread between quiet runs, which within this one measurement ranges from 885 to 1065 ms, so the margin under the budget is small. The p95 is still the first or second save after start.

### 3.4 Tests

- `bun test tests/dev-reload` in `packages/cli` (the reload tests of `relkit dev`, including the new test): 41 passing, 0 failing, 18 files, on a second run. A first run beside the host's other load (load 8 to 9) timed out in four tests (`no-bundle`, two in `candidate-exit`, one in `compile-failure`); each of those files passed when run again on its own (2, 3 and 5 passing).
- `bun run test:restart`: 9 passing, 1 skipped (the Postgres layout move, which needs a database), 0 failing.
- `bun run typecheck` in `packages/cli`: passes.
- What a save reloads is unchanged: the only change to the product is when the type checker restarts, which reloads never wait for. In the profiles every save still reimported the same 12 modules and was swapped in the same process.

### Findings beyond phase 3

- **The reference machine is rarely quiet enough.** As in phase 2, another project's builds invalidated the measurement. A release step that needs three quiet runs on it (D2) will often wait.
- **The development server takes 35 to 90 ms to answer a trivial route** in the container (20 ms of it in `server.invocation`). It does not slow the reload measurably, but it is the latency a developer sees on every request.
- **The dev check worker stamps every indexed source twice per check**, before the check and after it, and records the stamps read after the check. A file saved while a check runs may then be taken as checked, although the evaluation read it before the save; not reproduced, recorded for a later change. Recording the stamps read before the check would halve the `stat` calls and close that window.

## Phase 4: Check memory (2026-12-02)

### 4.1 Every diagnostic is pinned

`tests/compiler/check-diagnostics.test.ts` type-checks one fixture (`check-diagnostics-sources.ts`) through `typecheckProject`, once for a project that installs TypeScript 5.9.3 and once for one on 7.0.2. One test per diagnostic pins the `RELKIT_*` code, file, line, column, message and suggestion recorded in `fixtures/check-diagnostics.json`, and one test per file that nothing else is reported: 180 tests. They cover each message of `RELKIT_ROUTE_MODULE_TYPE` (unsupported name, named, default map, star and namespace exports; missing path input; not a route descriptor; no method) and the three event codes (`invoke` and `asTool`; the four invalid options; results from every kind of handler; the four factories as targets, through aliases, re-exports, casts and shorthand). They passed on the implementation before any change (commit `98b7ef2f9`). Seen to fail: a column moved by one (80 fail), an option left out (4), the event-only test off (50), a changed message (12), unions always accepted (4).

### 4.2 The diagnostics come from the project's `tsc` run

**How.** `packages/cli/src/compiler/check-probes/` finds the authored files with module resolution alone (no program, no declaration file parsed) and generates probes into a directory under `.relkit` that the check removes again. A generated `tsconfig.json` there extends the project's own and lists the same files and the probes.

- **Route modules** are type-level: each export is one line, `export type Probe12 = Report<RouteExport<Route0, "GET", Contract0>>;`, over `typeof import("…/route.js")`. A rejected probe is a compiler error on that line.
- **Event sources** ask about expressions inside functions, which no declaration file can name. A file with such questions is copied, with probe calls inserted in place and its module specifiers rewritten; the compiler's error at an inserted argument answers the question. Copies are written only when the project, or a package of it that depends on RelKit, mentions event functions at all; the generated benchmark app has none.
- The error's literal carries what the message needs, such as a target's id. `probe-results.ts` maps it to the diagnostic recorded when the probe was planned; every other error in the probe files is dropped. When the compiler reports an error about the configuration, the check runs it once more on the project's own configuration, so the error keeps its place in `tsconfig.json`.

**Removed.** A check with a compiler builds no TypeScript program. The in-process program is kept for two cases where it is the only one (`project-typecheck-program.ts`): prepared checks, whose input journal must see every file read, and a project that installs no compiler. The opt-in `check.unusedErrors` rule is now syntactic.

**Verified.** The 180 tests of 4.1 pass unchanged on TypeScript 5.9.3 and 7.0.2, on the Mac and on a clean Linux install (run 46813940063); so do `tests/compiler` (345 tests) and the language-service plugin's tests, which still use the program.

**Known differences**, none in a project whose configuration and syntax are valid:

- When `tsc` stops before it checks types (an error in `tsconfig.json`, a missing `types` package, a syntax error in a listed file), it also does not check the probes, so RelKit's type diagnostics appear together with the type errors, after that error is fixed. The check fails either way.
- A type annotation inside a factory's options that only names an event function (`typeof consumer`) is not reported on its own.
- `check.unusedErrors` compares names: one error imported under two names counts as unused when the handler uses the other one.

### 4.3 The processes are apart

`relkit check` now starts from a process that loads nothing of the CLI (`check-stages.ts`, bundled into `dist/bin.js`; 24 to 29 MiB on the Mac). It runs three processes one after the other: the CLI discovers, evaluates, normalizes and writes the probes, and exits; the project's compiler runs; the CLI starts again to publish the result. The design estimated a parent of about 200 MiB beside `tsc`; the starter takes about a tenth of that, at the cost of starting the CLI twice. `relkit build` and the deploy commands keep the check in their own process.

- **Test:** `packages/cli/tests/check-stages.test.ts` installs a compiler that records the process tree it runs in: only the starter (under 100 MiB) is alive beside it. The other tests compare the staged output with a check in one process, with and without a type error, and cover a failure before the compiler and an interruption during it.
- **Benchmark:** the memory sampler now records in how many samples the compiler was alive, and in how many another process of the check was alive beside it (`compilerSamples`, `overlapSamples`); the budget check fails on any overlap. Results in 4.4.

### 4.4 Measured: what `relkit check` adds

**On the reference machine** (`evidence/check-memory/reference-machine.json`, commit `63c5f3e94`, container of 2.1, valid: load 3.0 to 3.9 before each run, other work 0.62 to 0.70 CPUs, nothing swapped out, longest sampling gap 36 ms). Peak of the process tree in MiB, `relkit check` / `tsc` = added:

| Functions | Run 1                 | Run 2                 | Run 3                 | **Median added** | Ratio |
| --------- | --------------------- | --------------------- | --------------------- | ---------------- | ----- |
| 10        | 439.3 / 198.1 = 241.2 | 437.3 / 223.1 = 214.1 | 431.4 / 217.5 = 214.0 | **214.1**        | 1.98  |
| 100       | 523.9 / 316.4 = 207.5 | 513.6 / 301.1 = 212.5 | 525.6 / 300.2 = 225.3 | **212.5**        | 1.71  |
| 500       | 755.2 / 650.9 = 104.3 | 757.1 / 685.6 = 71.5  | 749.6 / 653.5 = 96.1  | **96.1**         | 1.15  |

**On GitHub runners**, the job's steps beside `v0.10.0` on the same runner, three runs each, every run valid (temporary workflow run 46813940063, removed again; `evidence/check-memory/github-runner/`). Median MiB added, this commit against the release:

| Runner CPU         | 10            | 100           | 500           | Check peak at 100 |
| ------------------ | ------------- | ------------- | ------------- | ----------------- |
| Intel Xeon 6975P-C | 232.1 / 425.4 | 222.0 / 457.4 | 93.5 / 561.0  | 534.8 / 763.8     |
| AMD EPYC 9V74      | 213.5 / 427.1 | 210.1 / 469.2 | 101.7 / 506.4 | 516.9 / 785.1     |
| Intel Xeon 6975P-C | 226.1 / 424.1 | 224.2 / 465.2 | 113.5 / 558.9 | 529.7 / 773.8     |

At 100 functions the added memory is halved, 210 to 224 MiB against 457 to 469, and the check is also faster (4.3 against 5.7 s on the Xeon, with the CLI started twice). The peak at 10 and 100 functions is now the preparation stage (the CLI and the evaluator), and at 500 functions `tsc` with the starter beside it.

**A first measurement on the reference machine is invalid** and kept as `reference-machine-invalid.json` (run 2: 519 MiB swapped out; run 3: 2.19 CPUs of other work, both from another project's build). It was repeated for that reason only; its valid run 1 added 221.7, 209.0 and 55.0 MiB.

**Processes.** The evaluator, or any CLI process but the starter, was never alive together with `tsc`. The sampler counted 1 sample with a second process in a few runs. Two causes, both in the sampler: `ps` does not read the process table at one instant (fixed by requiring the same two processes in two samples in a row), and an exiting `tsc`, which on Linux shows as `[tsc]` with no memory and no command line while its memory is torn down, was taken for another process. The second was seen in an instrumented container run (process 792, parent 783 the `tsc` launcher, resident 0, command `[tsc]`), and such rows are now left out. The reference report above was taken before that second fix and still counts it once, at 500 functions in run 1.

**The figure.** In the 12 valid runs of the four valid measurements, the 100-function check added 204.1 to 228.2 MiB. The budget is **260 MiB at 100 functions**: 14 percent above the largest single run and 22 percent above the reference median, and 43 percent below what `v0.10.0` adds. At 10 and 500 functions, advisory: 260 and 150 MiB. Decided by the lead under the owner's delegation, 2026-12-02, to revisit (`design.md`, open question 2). Reload in the same reference measurement: p95 at 100 functions 959, 1014 and 984 ms, median 984 ms.

### 4.5 Budgets

`budgets.ts` states the memory budget as `memoryAddedMib`, judged on the median over the runs of `check peak − tsc peak`; the ratio stays in the report, the message and the benchmarks page. Misses at 100 functions block, misses at 10 and 500 are warnings. `check-dev-loop-budgets.ts --advisory <metrics>` makes named metrics warnings. The release-readiness job passes `--advisory reload-p95`: the memory budget blocks there, and the reload budget, which the owner's decision of phase 3 gives to the reference machine, stays a warning on the runner until the runner meets it. Without the option, as for the reference machine's report, both 100-function budgets block.

Tests: `scripts/tests/dev-loop-blocking.test.ts` (a report whose median is 1 MiB over the figure fails with exit 1 under the job's own options, one with a single run over it passes), and `dev-loop-benchmark.test.ts` (only 100 functions block; the overlap rule; reading a process tree). Seen to fail with the blocking size changed (3 tests), the limit doubled (2) and the overlap ignored (1).

### 4.6 The same diagnostics on real projects

The previous implementation (`98b7ef2f9`) and the new one were run on the same projects and every diagnostic compared (code, severity, file, line, column, message, suggestion), as they are and with faults injected: an unsupported export, a non-method, an untyped method and a star export across the route modules, and for every function an `.invoke`, an event function with `.asTool`, and event functions as tool targets; each also with `check.unusedErrors` on.

| Project                                             | Diagnostics as it is | With faults (of these `RELKIT_*`) | Result |
| --------------------------------------------------- | -------------------- | --------------------------------- | ------ |
| `examples/commerce`                                 | 0                    | 24 (13)                           | same   |
| `examples/auth-drizzle`                             | 0                    | 4 (2)                             | same   |
| `examples/data-model`                               | 0                    | 2 (1)                             | same   |
| `examples/schema-libraries`                         | 0                    | 9 (5)                             | same   |
| Template `agent`                                    | 0                    | 5 (3)                             | same   |
| Template `api`                                      | 0                    | 16 (11)                           | same   |
| Template `fullstack`                                | 0                    | 4 (3)                             | same   |
| Template `minimal`                                  | 0                    | 5 (3)                             | same   |
| Template `tasks`                                    | 0                    | 4 (3)                             | same   |
| Logistics, plain copy, as it is                     | 0                    | —                                 | same   |
| Logistics, plain copy, moved to the current package | 203                  | 549 (188)                         | same   |

The logistics application (36 route modules, 63 functions) was copied without its environment files. It still uses `@relkit/app`, so it was compared once as it is and once with its imports renamed to `relkit` and the workspace packages linked; the renaming leaves 203 type errors from older APIs, which both implementations report alike. The type-check step took 2.6 s instead of 4.5 to 5.5 s there, and 0.15 to 0.4 s instead of 1.1 to 2.4 s on the templates and examples.

## Phase 5: Core features on every Tier 1 runtime (2026-12-02)

Runtimes used locally: Bun 1.3.10, Node 22.23.2, Node 24.22.2 (macOS arm64). CI: Bun 1.3.10, Node 22.23.5, Node 24.22.3.

| Core features (29)    | Bun | Node 22 | Node 24 |
| --------------------- | --- | ------- | ------- |
| Tested before (1.4)   | 23  | 19      | 20      |
| Tested now            | 28  | 26      | 29      |
| Not offered by target | 1   | 3       | 0       |
| Without a test        | 0   | 0       | 0       |

Not offered, each with its reason in the table: Docker and Railway on Node 22 (the generated Node image is Node 24), Vercel on Bun and on Node 22. **Railway and Vercel count because their newcomer tests run on a schedule for the listed runtimes; neither has completed a run**, as they are gated on repository variables (1.4). The check proves that a workflow runs them, not that it was ever green; the Railway newcomer test is a 1.0 criterion of its own.

### 5.1 The coverage table and its check

`scripts/maturity-coverage-table.ts` holds the table, `scripts/maturity-coverage.ts` the check (`bun run check`, the static job), `scripts/maturity-workflows.ts` reads what each workflow job runs on which leg. Before the nightly workflow existed the check listed 168 problems; with it, none. Fixtures in `tests/unit/maturity-coverage.test.ts`: no test for a runtime (names the feature and the runtime), a listed file that does not exist, a listed test no workflow runs, a test only a pull-request workflow runs, a runtime left out by something that is not a deploy target, and a row that is not Core. The first version of the reader accepted everything, because `vitest run --config vitest.config.ts` in `upstream-agents.yml` was read as a prefix of every file; the missing nightly workflow showed it, and a test now pins it.

### 5.2 The Core application

`tests/core-app`, built and served by `bun scripts/runtime-http-suite.ts --app core --runtime bun|node [--executable <path>] [--tests <names>|--serve]` (`scripts/runtime-core-app.ts`). The CLI that migrates the database and builds runs on the runtime under test. It builds, starts and passes on the three runtimes locally (15 to 20 s each, Docker services included) and in CI.

### 5.3 Its tests

Eleven files, 17 tests: events, jobs, schedules, cache, buckets, better-auth, telemetry (the gaps of 1.4), and schemas with the OpenAPI document, env-config, agents with tools and graphs, realtime. Each passes on the three runtimes. Each was seen to fail with its feature broken, on Node 24:

| Test        | What was broken                          | Failed                     |
| ----------- | ---------------------------------------- | -------------------------- |
| events      | the local event provider's fan-out       | delivery                   |
| jobs        | the local worker's lease of the next run | both tests                 |
| schedules   | the Postgres schedule tick               | the interval               |
| cache       | the Redis client's `get`                 | read back and removed      |
| buckets     | the S3 provider's `put`                  | stored, listed and removed |
| better-auth | the route guard                          | 401 without a session      |
| telemetry   | the server's log writer                  | the log with the trace     |
| schemas     | the input schema's minimum length        | refused before the handler |
| env-config  | the configured greeting                  | the override               |
| agents      | the agent's answer                       | the run's answer           |
| realtime    | the function's publication               | the subscriber             |

The graph test first accepted a run that was still running (it failed 2 of 4 runs, once by chance with another mutation); it now waits for the idle thread and passed 6 of 6.

**A product bug found and fixed: `context.jobs.<name>.trigger()` failed in every built server, on every runtime.** The generated server keyed the job clients by the graph node id (`job.reports.build-job`) while a dependency names the job by its declared id, so the call ended in `DependencyNotConfiguredError` and a 502. Nothing in CI triggered a job through a served application. Fix: `packages/cli/src/commands/build-server-runtime.ts`; tests: `packages/cli/tests/commands/build-server-job-clients.test.ts` and `tests/core-app/tests/jobs.test.ts`; changeset `context-jobs-built-server`.

### 5.4 Provider conformance

New modules: `packages/testing/tests/conformance/local-providers-conformance.mjs` (events, jobs, cache and buckets of the local providers) and `integrations/packages/s3/tests/conformance/s3-conformance.mjs` (MinIO in Docker). Both pass on the three runtimes. The only skipped cases are those the provider has nothing for: no backend to break (events, cache, buckets), no fault injection (`unknown-acknowledgement` of jobs), no signed URLs (local buckets), nothing to close (S3). Broken on purpose: a local cancel that is not `requested` fails `cancel-race`; an S3 policy that is not enforced fails `policy`. Redis, SQLite, Postgres, local realtime, LangChain and AI SDK already had theirs.

### 5.5 The tools

`--tools` of the same script runs four modules directly on the runtime, with no test runner or loader: `imports.mjs` (the client with its HTTP and server clients, the testing package's fakes and `invokeFunction`), `test-application.mjs` (`createTestApplication`), `create.mjs` (`create-relkit` and `relkit add`) and `relkit-mcp.mjs` (`relkit dev`, `relkit mcp` over standard input, a function invoked through it). All pass on the three runtimes. A renamed MCP tool fails `relkit-mcp.mjs`. Creation, migration, check, dev and the Inspector under Node 22 and 24 with no Bun installed stay with the `node-creation` job; the Inspector on Bun with its container image, whose entry point is Bun.

**Two product bugs found and fixed.**

- **`@relkit/client/server` and `@relkit/client/server/tanstack-query` could not be imported on Node** (`ERR_PACKAGE_PATH_NOT_EXPORTED`): they exported only a `bun` condition, and their code uses nothing of Bun. Both now export `node` too. Changeset `client-server-on-node`; docs pages `ssr` and `transports` updated.
- **`createTestApplication` worked on Bun only** (it loaded sources with Bun's transpiler, globs and file API). On Node it now uses the CLI's TypeScript hooks, and `@relkit/testing` declares its Node range. Changeset `testing-on-node`. `createTestHttpListener` still needs Bun and now says so.

### 5.6 The feature selection and the legs

`scripts/core-selection.ts` selects features from changed paths; CI passes its suites to `core-runtimes.yml`. On one-feature diffs: `packages/better-auth/src/index.ts` selects Better Auth, suite `core-app`, test `better-auth`; `integrations/packages/s3/src/s3.ts` selects Buckets, suites `local-conformance`, `s3-conformance` and `core-app`, test `buckets`; a docs page selects nothing; the engine, the compiler, a runtime adapter or `bun.lock` selects all 29 features and 17 suites. `tests/unit/core-selection.test.ts` pins these and that every suite is a step and every step a suite.

Legs with every suite, the most a pull request can select (nightly run 46826496527): **Bun 217 s, Node 22 224 s, Node 24 222 s**; the slowest seen was 286 s (Node 24, run 46825634359). The limit is 480 s. The HTTP suite took 134 to 217 s per leg. The pull request of the change itself (phase 7) is the second proof.

### 5.7 The nightly run

`core-nightly.yml`, proved with a temporary push trigger on this branch that is removed again:

- Run 46825634359 was red: on the Bun leg `bun x --bun` puts a `node` that is Bun on the path, so the SQLite wrapper's Node case ran on Bun. The suite now runs its module on the leg's runtime. Every other job passed.
- **Run 46826496527 is green** on all legs and jobs, 5 min 43 s in all.
- Run 46827465785 (deliberately failing fixture) is red, and its report step printed the issue it would open: `dry run: gh issue create --title Core nightly fails --body ...` with the run's address and the failed job. No issue was opened. Opening and commenting are tested with a stubbed `gh` in `tests/unit/release-core-nightly.test.ts`.

Not proven: the schedule and `workflow_dispatch` themselves, which need the file on the default branch, and a real issue, which was not authorized.

### 5.8 The release gate

`scripts/release-core-nightly.ts`, the `core-nightly` job of `ci.yml`, which `pack` needs. A dry run in this checkout, with its real history and a stubbed list of runs: no run, refused; a failed run at the commit, refused and named; a green run before later Core commits, refused with the commit and the path; a green run at the commit, accepted; the real 0.10.0 version commit `6a9d3e2bc` with a green run at its parent, accepted. The same cases are unit tests. No release was triggered.

### CI on the branch

The first full CI run (46826531218) failed three jobs. The fixture's name `@relkit/core-app` matched the fixed release group `@relkit/*` and has no version, which broke `changeset status` (the versioning and beta rehearsals); it is now `relkit-core-app`. The inspector container's `docker buildx build` failed after 14 s without a message, while the nightly run built the same image from the same commit; the helper dropped Docker's own output and now reports it, so a repeat explains itself. The cause of that one failure is not known; it did not repeat in run 46827718022.

The second full run (46827718022) passed every job but two, with one cause: `apps/docs` type-checks `scripts/release-package-leaves.ts`, whose type had no `node` condition. It is added, and the docs check and tests pass locally. **Run 46833526236 is green with the CI Gate** on its second attempt; on the first, one Bun leg failed in `bun install --frozen-lockfile` (npm answered that `@orpc/tanstack-query` 1.16.1 does not exist, while the other jobs installed it from the same lockfile).

### Findings beyond phase 5

- **`relkit check` on Bun dies without a location when a module throws and two routes reach it.** Bun 1.3.10 resolves the second import of a module whose dependency threw as if it had loaded (reproduced in four files without RelKit); the evaluator then reports `RELKIT_EVALUATOR_PROTOCOL_INVALID`. Node reports the real error. Seen with `every: "1s"`, an invalid duration.
- **`relkit dev` refuses its own version when `RELKIT_INTERNAL_ENDPOINT_TOKEN` is set** ("exited with code 0 before it was ready"); without the variable the same project serves.
- **`trigger()` on a job descriptor in a raw route fails** with `RELKIT_JOBS_RUNTIME_UNBOUND`; the commerce example's `orders/export` route, which the docs show, does that. Functions with `dependencies.jobs` work.
- **The "Jobs and schedules" row names the local backend, which offers no schedules,** progress or run observation to an application, although its adapter's own metadata claims read, list, observation and cancel.
- `packages/cli/tests/commands/dev-watch-content.test.ts` assumes a sorted directory and fails on APFS; it runs in no workflow (from #207).
- Bun's `x --bun` shadows `node` for every child process, so a Vitest suite on the Bun leg must not spawn `node` to mean Node.
- `bun.lock` hoists two packages differently with the new workspace package; no version changed.

## Phase 6: Pages and criteria (2026-12-02)

### 6.1 Status block of the 1.0 criteria

`apps/docs/content/_snippets/generated/criteria.mdx`, included by the versioning page, is generated by `scripts/metrics/criteria.ts` from `apps/docs/data/metrics.json`, the two container reports and `coverageProblems()`. `bun --cwd=apps/docs run generate:check`: "Generated documentation is current." (1 min 18 s). `tests/unit/criteria.test.ts` (6 tests): every criterion without a report shows "No data" and names its job or release step, and `metrics-coverage.test.ts` checks that each named job or step exists. Each verdict test was seen to fail with the code broken on purpose: a verdict that is always "met" (2 failures), a page that renders a refused report (1), a block that ignores a missing metric (1).

The page now shows, of 9 criteria: 8 met, 0 not met, 1 without data.

| Criterion                                 | Value                                                           | Source                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Core features have tests on every runtime | 29 features; Bun 28 (1 not offered), Node 22 26 (3), Node 24 29 | coverage check                                                                                            |
| Their nightly run passes                  | no data                                                         | `core-nightly.yml` has not run on `main`                                                                  |
| Creation on Bun / on Node 22 and 24       | 5 of 5 / 5 of 5 templates                                       | canary run 46761210693 on `main` / run 46902687234, dispatched on this branch with `create-relkit@latest` |
| Railway in under 15 minutes               | 1 min 40 s                                                      | the committed local result of 2026-11-06; no CI run has completed                                         |
| First route in under 5 minutes            | 14 s                                                            | walkthrough run 46470953196 (recorded no host)                                                            |
| HTTP suite                                | Bun 1.3.10, Node 22, Node 24                                    | run 46833526236 on this branch                                                                            |
| Reload p95 / added memory                 | 984 ms / 212.5 MiB                                              | `evidence/check-memory/reference-machine.json` (`63c5f3e94`)                                              |

### 6.2 Restated criteria and targets

The versioning page names the reference container, the reference machine, 1 second and 260 MiB; `scripts/metrics` takes both limits from `DEV_LOOP_BUDGETS`, so the two cannot differ. Reload and memory are judged on the reference machine's report; the GitHub runner's value is in the detail. `bun scripts/user-text.ts`: passed. Metrics and criteria tests: 28 pass; `bun test ./tests/unit`: 342 pass. `tsc` over the new and changed tests under the strict base settings: clean except one error in `metrics-refresh.test.ts:120`, which is older than this change; `apps/docs` `tsc --noEmit`: clean.

### 6.3 Benchmarks page

With the report of 3.2 (`reload-100/reference-machine-quiet-schema-cache.json`) and of 2.4 (`github-runner/xeon-6975p-c-1/report.json`) in place of the committed data, `generate --content-only` and `blume build --strict` passed, and `dist/docs/benchmarks/index.html` held both hosts, the limits, the commit and the values 930 ms and 1375 ms. The page is committed with newer measurements (`design.md`, decisions of phase 6, 1): the reference report of 4.4 and the runner report of run 46833526236 at `95895cf0f` (1038 ms, 214.4 MiB). The native run of 2026-11-04 is deleted, and a report that is not a valid container measurement is not rendered.

### 6.4 Release checklist

`RELEASE_CHECKLIST.md`, "Before versioning a release", has the step "Reference measurement" with the commands and the two committed files. `bun x prettier --check RELEASE_CHECKLIST.md` passes.

### Findings

- **A green dispatch of `ci.yml` proves nothing on a branch:** it is the release workflow, and every job is skipped (run 46902679067). The CI evidence is `checks.yml`, as it was in phase 5.
- **Reload has little room:** 984 ms in the newest reference measurement, 930 ms in that of 3.2, single runs 885 to 1065 ms. The measurement of 7.3 can miss the budget without a code change.
- **No automatic check refuses a release without a reference measurement.** The specification says the release is refused without one; today the checklist step and its two commands do that. A check that the committed report is valid, meets the budgets and covers the release commit does not exist, and no task asks for one.
- **The nightly criterion has no data until `core-nightly.yml` runs on `main`.** The metrics input query was tested against `creation-canary.yml` on `main`; for `core-nightly.yml` it returned nothing, as expected.
- **The Railway value is a local run of 2026-11-06.** The next weekly report, which reads only CI, will show "no data" until `railway-newcomer.yml` completes a run. The Vercel newcomer test has not completed one either.
- **The metrics page follows a new reference report at the next metrics run;** the versioning and benchmarks pages follow it at once.

### CI of phase 6

- **First run, red:** `checks.yml` 46902985569 at `2a8804bac`. The static job, the contributor quickstart (which runs `prepush`) and the clean packaging rehearsal failed for one cause: 8 `cross-package-relative-import` violations, because two docs scripts imported `scripts/**` directly. `bun run check` had not been run before the tasks were first ticked; the ticks were withdrawn in `88f5ef264`.
- **Fix, `28b7df15f`:** the renderers are in `scripts/metrics` and reach the docs generator through the edge that was already approved (`metrics-page.ts` to `scripts/metrics/render.ts`). `scripts/docs-build-imports.ts` is unchanged. Afterwards `bun run check`, the other commands of the static job, `generate:check`, the docs `tsc`, 165 docs tests and 342 unit tests passed locally.
- **Second run, green:** `checks.yml` 46909991175, attempt 1, at `88f5ef264` (code as of `28b7df15f`), with the gate, the static job, the quickstart, packaging and the benchmark. The benchmark job built the page from its own report: AMD EPYC 9V74, reload p95 at 100 functions 1348.5 ms, added memory 209.0 MiB, within 15 percent of the previous release. The committed page keeps the report of run 46833526236 until 7.3.

## Phase 7: Proof and archive (2026-12-02)

`origin/main` (rel-kit/relkit#223, the 0.11.0 version commit) was merged without a conflict. `bun --cwd=apps/docs run generate:check` found the generated files current after it.

### The release gate, and every requirement against the code

The specification says about a release: "a valid measurement from the reference machine at the release commit shows the 100-function reload and memory budgets met, and the release is refused without it". Nothing refused it (finding of phase 6). `scripts/release-benchmarks.ts` and the `benchmarks` job of `ci.yml`, which `pack` needs, now do; the rules are in `design.md`, decisions of phase 7.

- **Tests:** `tests/unit/release-benchmarks.test.ts`, 7 tests: missing, unreadable, invalid, incomplete, uncommitted, stale and valid reports, a missed budget, another machine, the runner's report, and the workflow. Each of 8 mutations of the gate (a missing report accepted; validity, coverage, budgets, sizes, uncommitted changes, CPU and core count ignored) fails a test.
- **Dry runs with the real history:** `origin/main` (f2d644135), refused: both reports missing. This branch before the measurement, refused: the report of 4.4 measured `63c5f3e94`, and `bun.lock` differs. The branch with the final reports: accepted. Simulated commits on `origin/main`: the branch squashed, accepted; a version commit after it, accepted; a later change to `packages/cli/src/bin.ts`, refused and named. A fresh clone of `main` fetched the measured branch commit by its SHA.

Every other requirement of the three delta specifications was read against the code. Two did not hold and are fixed:

- **"The engine, the compiler or a runtime adapter" selects everything:** `packages/relkit/src/diagnostics/`, `index.ts` and the package manifest selected nothing, and `launcher/` only the CLI. They are shared paths now; a test requires every source of `relkit` and `@relkit/cli` to be a Core path (2 tests fail with the old list).
- **Each criterion shows its host:** the first-route row showed "Not recorded". The walkthrough was run again (run 46919139313) and recorded its runner.

Also fixed: the strict type error of `tests/unit/metrics-refresh.test.ts` (strict `tsc` over it and the gate's files is clean), and `sourceSavedSince`, which only its own test used.

### 7.1 Changesets

Six of their own: `check-memory-tsc`, `client-server-on-node`, `context-jobs-built-server`, `dev-schema-snapshot-cache`, `dev-typecheck-quiet-restart`, `testing-on-node`. They cover every package source the diff against `origin/main` changes; the rest is tests, scripts, workflows, documentation and one development dependency (`@relkit/s3`). None repeats one of the thirteen that #223 consumed. `bun run changeset status` passes: a minor of the fixed group.

The pull request's coverage check, which runs only there, also wants the packages that share the root manifest, because it counts any change of the root `package.json` (here a workspace member and the `check` script) for the whole group. `core-runtimes-release` lists them, and says that they have no change of their own.

### 7.2 Suites

At `45025f620`, and again at `0d715e63a`, with nothing else running: `prepush`, `test:types` (247 tests), `test:packages` (3450 passed, 4 skipped, and ten smaller runs) and `openspec validate --specs` (40 passed). The first prepush failed one unit test, and CI run 46919366277 failed the same test in two jobs: the nightly gate's test expected `bun.lock` as the first Core path of a dependency commit, and the package manifest now comes first. The expectation is corrected.

### 7.3 Final measurements

In the container: 4 CPUs on cores 0-3, 6 GiB without swap, 100 MiB/s on the volume's device, each read back from the control group. Every run valid; three runs each; `evidence/final/`. 100 functions:

| Host                                       | Commit      | Reload p95, ms     | Median  | `check` adds, MiB     | Median    |
| ------------------------------------------ | ----------- | ------------------ | ------- | --------------------- | --------- |
| Reference machine (Apple M1 Pro, 10 cores) | `0d715e63a` | 956 / 909 / 852    | **909** | 219.9 / 197.8 / 198.8 | **198.8** |
| GitHub runner, AMD EPYC 9V74               | `0d715e63a` | 1314 / 1253 / 1206 | 1253    | 211.5 / 224.6 / 213.6 | 213.6     |
| The same runner, release v0.11.0           | `f2d644135` | 1301 / 1656 / 1640 | 1640    | 477.2 / 462.0 / 470.7 | 470.7     |
| Reference machine                          | `45025f620` | 923 / 895 / 902    | 902     | 203.4 / 204.4 / 217.0 | 204.4     |
| GitHub runner, AMD EPYC 7763               | `45025f620` | 1703 / 1695 / 1755 | 1703    | 204.4 / 188.1 / 183.8 | 188.1     |
| The same runner, release v0.11.0           | `f2d644135` | 2264 / 2118 / 2413 | 2264    | 444.4 / 460.9 / 456.7 | 456.7     |
| GitHub runner, AMD EPYC 9V45               | `617ddc758` | 1172 / 983 / 1031  | 1031    | 227.4 / 229.0 / 225.5 | 227.4     |

**Both 100-function budgets hold on the reference machine** (1000 ms, 260 MiB), twice. The second measurement was needed because the CodeQL fix (below) changed package code after the first; it was not taken for its value. A run in between, of `1c7e67b69`, was stopped in its second run when CodeQL still objected, and is not judged. During the final runs other work used 1.75, 1.35 and 0.42 CPUs (limit 2.0), and the load before them was 2.8 to 3.6 on 10 CPUs.

The GitHub runner guards: against v0.11.0 on the same runner, reload is 23.6 percent and the check peak 31.5 percent lower. It meets the memory budget and not reload, so reload stays advisory there. The 10- and 500-function reload budgets are missed everywhere, as before; they do not block. The pages are generated from the two reports at `0d715e63a`.

### CodeQL on the pull request

One critical alert, `js/command-line-injection` in `packages/cli/src/check-stages.ts`: the starter of a staged check took the compiler's executable from an array that also held the command line, and from the hand-over file. It now runs only its own runtime; the file gives a launcher and its arguments. A project whose `tsgo` is linked without its package is checked in one process instead, so that no other compiler replaces it (a test fails when it does). The fix is `1c7e67b69` and `0d715e63a`; CodeQL passes. 7.2 was run again in full afterwards, with the same results.

### The registry stall

On one leg of the HTTP suite in run 46924115860 (Bun) and in run 46956434628 (Node 24), `bun install --lockfile-only` in the release staging directory stayed at "Resolving dependencies" until its limit of 120 s; the other legs of the same commits took 20 to 30 s for the whole step. The first was taken for external. After the second its cause was reproduced: against a local registry that leaves one request without an answer, Bun 1.3.10 still waits after 100 s and sends no second request, so one silent connection uses up the limit. The command is idempotent, so `scripts/registry-command.ts` gives an attempt 60 s and repeats a stalled one, at most three times; any other failure stays final. Tested in `scripts/tests/release-command.test.ts` (seen to fail without the repeat, and with every failure repeated).

From 16:30 to 19:12 UTC GitHub Actions had a major outage: run 46924115860 could not repeat its job and the pull request's first event was lost.

### 7.4 Review

The diff against `origin/main` was reviewed: the product sources, the workflows and the scripts line by line, the tests, data and documentation by scan (machine paths, secrets, focused tests, debug output, to-do marks, temporary triggers). No temporary workflow or trigger remains. One leftover was removed (`sourceSavedSince`). The change was archived before the pull request's run, as in rel-kit/relkit#222; the three specifications keep their purposes, and `openspec validate --specs` passes.

### The pull request

rel-kit/relkit#225. Its run 46956417118 at `0d715e63a`:

- **5.6:** the change touches the lockfile and the engine, so the selection chose all 29 features and every suite. The legs took 3 min 33 s (Bun), 5 min 26 s (Node 22) and 5 min 35 s (Node 24), under eight minutes. A pull request that touches one feature is proved by the selection's tests and dry runs (5.6 above), not by this pull request.
- Earlier runs: 46951305585 failed the changeset coverage (7.1), and 46954978126 CodeQL.
- **Run 46956417118 is green on attempt 1** with the gate, CodeQL and the creation canary: 58 checks passed, 9 skipped (three cloud deploys and their three sweeps, which need repository variables or secrets, and three that apply to other events). Every other task of this file was verified by it or by its own evidence. The commits after `0d715e63a` change the release tooling (the repeated registry read), data, pages and this record, and the pull request's final run covers them.
