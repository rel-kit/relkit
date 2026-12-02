# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. Run a benchmark only on a machine with no other building or testing job, and never while another session works.

## 1. Baseline

- [x] 1.1 Record in `evidence/report.md`, without machine paths: the six budgets, the last three reports of the release-readiness benchmark job with their hosts, and the spread between them.
- [x] 1.2 Measure the 100-function reload at the `0.9.0` commit and at `main` on the reference machine, three runs each; decide from the result whether the rise on the GitHub runner is a regression, and bisect it if it is.
- [x] 1.3 Test which CPU, memory and disk limits Docker enforces on the reference machine and on a GitHub runner, by reading them back from the control group and by a disk write test; record the result and get the owner's approval of the limits.
- [x] 1.4 For each Core feature, record which tests exercise it on Bun, on Node 22 and on Node 24 today, which runner each uses and which workflow runs it; count the features without a test on a Node runtime.
- [x] 1.5 Record the duration of every suite that 1.4 lists.

## 2. The reference container

- [x] 2.1 Add the container definition and a `--container` mode to `scripts/benchmark-dev-loop.ts` that builds the image, creates the volume, applies the approved limits and runs the benchmark inside; verify the report holds the limits as read from the control group.
- [x] 2.2 Make a run invalid when a limit was not enforced or the host's load is above the stated value, and make the budget check refuse an invalid report; verify with fixtures for both cases.
- [x] 2.3 Measure three runs and judge the median p95; verify with a fixture of three reports that the median decides and all three are kept.
- [x] 2.4 Run the same container in the release-readiness job; verify the uploaded report names the GitHub host and the enforced limits.
- [x] 2.5 Add the comparison with the previous release's value from the same runner, failing above 15 percent; verify it fails on a fixture with an injected delay and passes on the spread recorded in 1.1.

## 3. Reload at 100 functions

- [x] 3.1 Fix the regression if 1.2 found one; verify the container measurement at `main` is back within the spread of the `0.9.0` value.
- [x] 3.2 Measure the 100-function reload in the container on the reference machine; if the median p95 is under 1000 ms, record it and skip 3.3.
- [x] 3.3 Profile a save in the container, list each cost with its share, and fix costs one commit at a time with the measured effect in the message, until the median p95 is under 1000 ms. If it cannot be reached without incremental compilation, stop, record the profile and get the owner's decision.
- [x] 3.4 Verify the reload tests of `relkit dev` and the restart suite still pass, and that no optimization changed what a save reloads.

## 4. Check memory

- [x] 4.1 Write one test per diagnostic of the route-module and event-source checks that pins its `RELKIT_*` code, file, position and message on a fixture; verify they pass on the current implementation.
- [x] 4.2 Generate the type assertions and report those diagnostics from the project's `tsc` run; remove the in-process TypeScript program; verify the tests of 4.1 pass unchanged, on TypeScript 5.9 and TypeScript 7.
- [x] 4.3 Run discovery, evaluation and normalization in a child that exits before `tsc` starts; verify with the benchmark's process sampling that the evaluator and `tsc` are never alive together.
- [x] 4.4 Measure peak memory of `relkit check` and of `tsc` at the three sizes in the container, three runs each; record what `relkit check` adds, and get the owner's approval of the figure for 100 functions.
- [x] 4.5 Restate the memory budgets in `budgets.ts` as added memory, keep publishing the ratio, and make the 100-function budgets block the release-readiness job; verify the budget check fails on a report over the figure.
- [x] 4.6 Verify `relkit check` reports the same diagnostics as before on the examples, the templates and a plain copy of the logistics application.

## 5. Core features on every Tier 1 runtime

- [x] 5.1 Add `scripts/maturity-coverage.ts` with the table of D6 and its check: a Core feature without a test for a runtime, a listed file that does not exist, or a listed test that is in no workflow fails; verify each failure with a fixture and add the check to the static job.
- [x] 5.2 Build the Core application of D7 and a script mode that serves its production build on a named runtime; verify it builds and starts on Bun, Node 22 and Node 24.
- [x] 5.3 Write its tests, one file per Core runtime feature that 1.4 found without a Node test; see each fail with the feature broken, and verify each passes on the three runtimes.
- [x] 5.4 Add runtime conformance modules for the Core providers that 1.4 found without one; verify each on the three runtimes.
- [x] 5.5 Cover the tools: the CLI's commands under Node without Bun, the Inspector started from each runtime, the client and the testing package imported under each; verify each on the runtimes it lists.
- [x] 5.6 Run the tests of changed features in the `runtime-features` job, creating the job if neither other change has; verify a pull request that touches one feature runs that feature's tests on three legs and that each leg stays under eight minutes.
- [x] 5.7 Add the nightly workflow that runs every listed test on the three legs and opens or updates an issue on failure; verify with a manual run and with a deliberately failing fixture.
- [x] 5.8 Make the release workflow require the latest green nightly run; verify on a dry run that a release at a commit without one is refused.

## 6. Pages and criteria

- [x] 6.1 Generate the status block of the 1.0 criteria on the versioning page from the metrics report, the benchmark reports and the coverage check; verify `generate:check` and that a criterion without a report shows "no data" and names its job.
- [x] 6.2 Restate the reload and memory criteria on the versioning page, and update the metrics targets in `scripts/metrics`; verify `bun scripts/user-text.ts` and the metrics tests.
- [x] 6.3 Make the benchmarks page show the container's limits, the reference machine's three runs and the GitHub runner's; verify the page builds from the reports of 2.4 and 3.2.
- [x] 6.4 Add the reference measurement to `RELEASE_CHECKLIST.md` as a release step, with the command and where the report is committed; verify the Prettier check.

## 7. Proof and archive

- [x] 7.1 Add the changesets; verify `bun run changeset status`.
- [x] 7.2 Run `bun run prepush`, `bun run test:types`, `bun run test:packages` and `openspec validate --specs`; verify each passes.
- [x] 7.3 Record the final container measurements from the reference machine and from the GitHub runner in the evidence, with the limits, the hosts and the three runs of each.
- [ ] 7.4 Review the complete diff, verify every task above on the pull request, then archive the change.
