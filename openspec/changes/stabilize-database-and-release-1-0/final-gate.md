# Final gate

Verification that was skipped during the phases and runs once at the end (see the header of `tasks.md`). A phase session adds a line when it skips a check a task names. Phase 8 runs every line for the first pull request, phase 10 for the second.

## Always

| Check | Command |
| --- | --- |
| Repository gate | `bun run prepush` |
| Types | `bun run test:types` |
| Packages | `bun run test:packages` |
| Integration | `bun run test:integration` |
| Specifications | `openspec validate --specs` |
| Pull request workflow, locally | `bun scripts/ci-local.ts` |
| Core runtime workflow on GitHub, Bun, Node 22 and Node 24 | dispatched run of the branch, after the owner pushes |

## Added by the phases

| Task | Skipped check | Command |
| --- | --- | --- |
| 1.2, 1.3 | Today's proofs on Node 22 and Node 24 (durations and failures) | The capability and replica jobs of `core-runtimes.yml` on the dispatched run, or by hand: `RELKIT_TEST_DOCKER=1 node --import tsx <script>` for each script of the baseline in `evidence/report.md` |
| 1.4 | The three new capability scripts on Node 22 and Node 24 | `node --experimental-strip-types` on `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts`, `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts` and `packages/relkit/tests/database/conformance/views-conformance.ts`, after phase 4 made them pass |
