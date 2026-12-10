# Write an AGENTS.md block in created apps

## Why

Coding agents write RelKit code from what their model remembers, and RelKit's APIs change before 1.0. The
`relkit` package now ships the docs of its own version in `node_modules/relkit/docs` (docs revamp task
P4-01), but nothing in a generated app tells an agent that they are there. None of the five templates has an
`AGENTS.md`, the file most coding agents read first.

## What Changes

- `create-relkit` writes an `AGENTS.md` into every generated app. It holds one block between
  `<!-- relkit:start -->` and `<!-- relkit:end -->`, at most ten lines: the project uses the installed
  version of RelKit, its APIs may differ from what a model remembers, the docs for that version are in
  `node_modules/relkit/docs`, the project's `check` script runs after each change (spelled for the selected
  package manager), and errors carry a `RELKIT_*` code and a docs URL.
- The block names the docs directory, not files in it, so renamed pages cannot make it stale.
- When the staged project already has an `AGENTS.md` (a template or a custom template root that ships one),
  only the marked block is replaced, or appended when the file has none; other text is kept byte for byte.
- New flags on `create-relkit` and `relkit create`: `--no-agents` leaves the file out, and `--agents` states
  the default, like the existing `--install`/`--no-install` pairs. The preview lists `AGENTS.md` when it will
  be written.
- The block is written by code at generation time. Template bytes do not change, and no tool-specific copy
  such as `CLAUDE.md` is written.

Not in this change: a `--yes` flag for non-interactive creation. See the open question in `design.md`.

## Capabilities

### Modified Capabilities

- `cli-scaffolding`: the supported creation flags gain `--agents`/`--no-agents`; generated projects carry the
  `AGENTS.md` block.

## Impact

- Packages: `create-relkit` (block, options, help, preview) and `@relkit/cli` (`relkit create` flags, help
  model and the contributor option schema).
- Docs: the generated CLI reference for `relkit create` and the create options snippet list the new flags.
- Tests: `tests/generator/agents-file.test.ts`.
