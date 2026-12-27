# Good first issue drafts

Five small, self-contained issues grounded in gaps found in the repository on 2026-11-05.
`scripts/launch/apply-github.ts` creates them (dry run by default). Each entry is a `##` heading
(the issue title), a `Labels:` line, and the body. The existing issue #174 (a docs gap in the Better
Auth reference) also gets the `good first issue` label; it is listed in the apply script.

## docs: add a README to @relkit/cli

Labels: good first issue, documentation

`packages/cli` has no `README.md`, so the package page on npm is empty.

**What to do**

- Add `packages/cli/README.md` with: what `@relkit/cli` is (the `relkit` command: `dev`, `check`,
  `build`, `add`, `deploy`, `migrate`, `mcp`), how to install it, and a link to the
  [CLI reference](https://relkit.dev/docs/api/cli).
- Use the product name `RelKit` in prose and follow `WRITING.md`.

**Done when** `bun run check` passes and the README renders on the package page after the next
release. `packages/relkit/README.md` is a good model.

## docs: add a README to @relkit/client

Labels: good first issue, documentation

`packages/client` has no `README.md`, so its npm page is empty.

**What to do**

- Add `packages/client/README.md`: what the typed client is, one short example of calling an API
  reference such as `api.orders.list`, and links to the client guide on https://relkit.dev.
- Follow `WRITING.md` (plain language, one product name).

**Done when** `bun run check` passes and the example type-checks if you add it to a docs page too.

## docs: add a README to @relkit/testing

Labels: good first issue, documentation

`packages/testing` has no `README.md`.

**What to do**

- Add `packages/testing/README.md`: what the package provides for testing RelKit apps, how to install
  it as a dev dependency, and a link to the testing docs.
- Follow `WRITING.md`.

**Done when** `bun run check` passes.

## fix(templates): type-check event functions in a new project

Labels: good first issue, bug

The templates' `tsconfig.json` lists `.relkit/generated/route-module-checks.ts` and
`.relkit/generated/context-registry.d.ts` under `files`, but not
`.relkit/generated/event-registry.d.ts`. In a project that defines an event function,
`tsc --noEmit` fails until you add the file by hand.

**What to do**

- Add the event registry to the `files` list of the templates that can define events, or document why
  `relkit add events` should add it instead.
- Template files are pinned by digest: re-pin it in `packages/create-relkit/src/create-capabilities-recorded.ts`
  (see the commit "re-pin the minimal template digest" for the pattern).

**Done when** a project created from the template and given an event function passes `bun run typecheck`.

## docs: link the jobs integrations from RELKIT_TASK_RUNTIME_UNAVAILABLE

Labels: good first issue, documentation

The fix on the page for `RELKIT_TASK_RUNTIME_UNAVAILABLE` says "Run these jobs through a jobs
integration such as `@relkit/inngest` or `@relkit/trigger`" without linking either package's docs.

**What to do**

- Find the code's catalog entry (search for `RELKIT_TASK_RUNTIME_UNAVAILABLE` under
  `packages/relkit/src/diagnostics`) and add links to the two integrations' docs pages.
- Regenerate the docs with `bun --cwd=apps/docs run generate`.

**Done when** the generated page links both packages and `bun run check` passes.
