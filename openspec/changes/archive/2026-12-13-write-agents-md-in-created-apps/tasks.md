# Tasks

> One pull request, docs revamp task P4-03. Check a box only after its verification passed. Files stay at or
> under 250 lines. `create-relkit` and `@relkit/cli` get one changeset each.

## 1. AGENTS.md block

- [x] 1.1 Add `packages/create-relkit/src/agents-file.ts`: the marked block of at most ten lines that names `node_modules/relkit/docs`, the `check` command for the selected package manager, and a merge that replaces only the marked block in an existing `AGENTS.md` or appends it; write it in the staged project after customization. Verify with `tests/generator/agents-file.test.ts`: block length and content, idempotent merge, a stray start marker kept as text.
- [x] 1.2 Generate each of the five templates without install; verify `AGENTS.md` holds the block exactly once and the result's file list names it, and that an `npm` project names `npm run check`.
- [x] 1.3 Create from a template root whose template ships an `AGENTS.md` with other text and an older block, and one with no block; verify only the block changes and the other text is kept byte for byte.

## 2. Opt-out flag

- [x] 2.1 Add `--agents`/`--no-agents` to `create-relkit` options, help and preview, and to `relkit create` with its help model and contributor option schema; verify `--no-agents` writes no file and the preview omits it, `relkit create --no-agents` writes no file, and `packages/cli/tests/help-examples.test.ts` and `packages/cli/tests/invocation/generator.test.ts` pass.
- [x] 2.2 Regenerate the docs CLI reference with `bun run generate` in `apps/docs`; verify `bun run generate:check` is clean and `relkit create` lists both flags.

## 3. Release

- [x] 3.1 Add changesets for `create-relkit` and `@relkit/cli`; verify `openspec validate write-agents-md-in-created-apps --strict`, `bun run check`, `bun run lint` and `bun run konsistent -- validate`.
