# Tasks

## 1. Evidence policy

- [x] 1.1 Add explicit functional report mode and validator support while preserving strict legacy semantics; verify slow starts, preparation, malformed samples, identity, partial reports, and rollback with focused tests.
- [x] 1.2 Update evidence readers and contributor guidance; verify retained legacy reports still pass and new reports cannot hide performance failures.

## 2. Workflow separation

- [x] 2.1 Use functional readiness in versioning and repair; add a separate strict performance workflow with retained evidence and verify workflow commands and report failures.
- [x] 2.2 Record the two hosted failures and replacement policy; validate the OpenSpec change and synchronize affected requirements.

## 3. Integrated validation

- [x] 3.1 Run targeted checks, bounded prepush, and exact packed readiness acceptance; retain outcomes and clean owned processes and fixtures.
  - Outcome: local `bun run prepush` and the focused suites passed on 2026-10-17 ([record](../../../../docs/evidence/release-readiness-gate-2026-10-17.md)). On 2026-12-04 the focused certification, readiness, release-check and benchmark-summary tests passed again (19 tests), and the hosted packed readiness acceptance passed: every `Release readiness / Measure creation` job of [CI run 47256000195](https://github.com/rel-kit/relkit/actions/runs/47256000195) on `main`. The older `Certify packed creation` job is skipped there; the release-readiness jobs replaced it. The temporary reports of the test run were removed.
- [x] 3.2 Review the complete diff, create the follow-up PR, observe CI, merge, and record the release action outcome.
  - Outcome: [PR #122](https://github.com/rel-kit/relkit/pull/122) merged on 2026-10-17 with its checks green. Release action: [Release run 47255999932](https://github.com/rel-kit/relkit/actions/runs/47255999932) built the validated artifacts and published `0.12.2` to npm on 2026-12-04.
