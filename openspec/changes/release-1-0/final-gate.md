# Final gate

Verification that was skipped during the sections and runs once at the end (see the header of `tasks.md`). A section session adds a line when it skips a check a task names. Section 5 runs every line.

## Added by the sections

| Task | What was skipped | How to run it | Result |
| --- | --- | --- | --- |
| 3.4 | `bun run test:integration` and `bun run test:generator` at the candidate, after sections 1 to 3 (both passed on Bun on 2026-12-10, at the 3.4 commit) | `bun run test:integration`, then `bun run test:generator` | |
