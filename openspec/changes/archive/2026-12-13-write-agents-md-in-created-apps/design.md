# Design: write an AGENTS.md block in created apps

## Decisions

1. **Written by default, with an opt-out.** Docs revamp decision D9 chose `--no-agents` over an opt-in flag.
   `--agents` exists only to state the default, as `--install`, `--git` and `--examples` do.
2. **Code writes the block, templates do not hold it.** `packages/create-relkit/src/agents-file.ts` writes
   it after the template is copied and customized, before installation. Template bytes and their measured
   digests stay as they are, and the `check` command in the block follows `--package-manager`.
3. **Markers own the block.** The block starts with `<!-- relkit:start -->` and ends with
   `<!-- relkit:end -->`. The first end marker is paired with the nearest start marker before it, and only
   that span is replaced. A file without a complete pair gets the block appended after a blank line.
4. **One file, no copies.** Only `AGENTS.md` is written; `CLAUDE.md` and other tool-specific files are not.
   The app skill under `.agents/skills/relkit` stays as it is.

## Open questions

1. **A `--yes` flag for non-interactive creation.** In a terminal, `create-relkit` always asks "Create this
   project?" before it writes. The docs Quickstart would benefit from one command that runs without that
   prompt, as `--yes` does in other creators. Not implemented in this change; it needs its own decision on how
   it combines with the prompts for name, template and destination.
