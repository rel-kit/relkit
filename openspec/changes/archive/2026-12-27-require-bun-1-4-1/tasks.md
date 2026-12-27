# Tasks

> No design file: the change has no open technical choice.

## 1. Policy

- [x] 1.1 Let `scripts/breaking-migrations.ts` accept a breaking change without a rule when it says `No code changes`, and refuse one in a patch. Verify `tests/unit/breaking-migrations.test.ts`.
- [x] 1.2 Write the policy on the pages that state it, with the `docs-writer` agent. Verify the docs checks and `bun scripts/user-text.ts`.

## 2. Bun 1.4.1

- [x] 2.1 Raise `engines`, the launcher messages and the CI matrix. Verify `tests/unit/runtime-matrix.test.ts` and `bun run check`.
- [x] 2.2 Refuse to serve on an older Bun. Verify the unit test, and start, `relkit dev` and `relkit doctor` on a real Bun 1.3.10 and 1.4.1.
- [x] 2.3 Remove the workarounds only an older Bun needs. Verify the runtime and proxy tests on Bun 1.4.1 and 1.4.5.
- [x] 2.4 Write the upgrade guide and the changeset. Verify `bun scripts/breaking-migrations.ts`.

## 3. Finish

- [x] 3.1 Have the `effect-reviewer` agent review the diff, and fix what it finds. Verify the focused tests again.

## Decided

- `No code changes` counts only as a sentence of its own, so a changeset that mentions the words in passing still needs its rule.
- `@relkit/testing` starts its own Bun listener and does not repeat the refusal; its `engines` field names the version.
- The answer to a request that closes the connection keeps its own handling, which Bun needs until 1.5.0. Pipelined requests stay undeclared in the Bun proxy suite: Bun 1.4.5 still closes the connection.
- Comments in the new files follow the use-effect skill (file headers and TSDoc) over the trait that wants few comments.
