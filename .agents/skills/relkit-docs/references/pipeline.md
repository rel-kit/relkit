# Docs pipeline

The site in `apps/docs` runs on Blume 2.2.5 on Astro 7.4.7 and builds to static files served at
`https://relkit.dev`. Blume's own documentation is installed at
`apps/docs/node_modules/blume/docs`; read it for components, frontmatter, includes and
configuration instead of guessing. `apps/docs/blume.config.ts` holds the tabs, sidebar, search,
redirects and `agents.llmsTxt` settings.

## Authored content

| What                                         | Path                                                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Getting started and Core concepts            | `apps/docs/content/docs/learn`, `apps/docs/content/docs/concepts`                                                                                              |
| Capabilities, Develop and ship, integrations | `apps/docs/content/docs/build`, `apps/docs/content/docs/operate`, `apps/docs/content/docs/integrations`                                                        |
| Guides                                       | `apps/docs/content/guides`                                                                                                                                     |
| Blog                                         | `apps/docs/content/blog`                                                                                                                                       |
| Shared partials, not routed                  | `apps/docs/content/_setup`, `apps/docs/content/_frontend`                                                                                                      |
| Executable setup examples for includes       | `apps/docs/examples/setup`                                                                                                                                     |
| Navigation catalogs                          | `apps/docs/scripts/guide-catalog.ts`, `apps/docs/scripts/*-guide-catalog.ts`, and `apps/docs/scripts/sidebar-catalog.ts` for the sidebar's sections and groups |
| Installation disposition per page            | `apps/docs/scripts/installation-coverage.json`                                                                                                                 |
| Redirects                                    | `apps/docs/redirects.json`                                                                                                                                     |
| Error catalog (source of the error pages)    | `packages/relkit/src/diagnostics/codes`                                                                                                                        |
| Authoring rules                              | `apps/docs/CONTRIBUTING.md`, `WRITING.md`                                                                                                                      |

## Generated output

Never edit these by hand. Change the source, then run `bun run generate` from `apps/docs`; the
entry point is `apps/docs/scripts/generate.ts`.

| Output                                                | Generated from                                                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API and CLI reference in `apps/docs/content/docs/api` | `docgen.json`, `apps/docs/scripts/generate-api.ts`, `apps/docs/scripts/docgen-process.ts`, `apps/docs/scripts/api-curation.ts`, `apps/docs/scripts/public-api-pages.ts`, package JSDoc and the CLI help model |
| One page per code in `apps/docs/content/docs/errors`  | `apps/docs/scripts/generate-error-pages.ts` from `packages/relkit/src/diagnostics/codes`                                                                                                                      |
| `apps/docs/content/_snippets/generated`               | Installation catalog (`apps/docs/scripts/installation-catalog.ts`) and related-page lists                                                                                                                     |
| `apps/docs/content/_snippets/source`                  | Copies of the repository files and regions named by `<include source="...">` (`apps/docs/scripts/source-snippets.ts`)                                                                                         |

`apps/docs/scripts/check-search.ts` keeps `/docs/api` out of site search. The Orders tutorial order
lives in `apps/docs/lib/start-journey.ts` and is checked at runtime by
`apps/docs/scripts/check-orders-tutorial.ts`.

`bun run build` ends with `apps/docs/scripts/build-llms.ts`, which replaces Blume's `llms.txt` and
`llms-full.txt` in `dist`. `llms.txt` links Getting started, The basics, Digging deeper, the guides
and the API reference as `.md` pages, with one line for error codes and no blog; `llms-full.txt`
holds Getting started, Core concepts and the guides in sidebar order. `apps/docs/tests/llms.test.ts` checks both.

## Checks

From `apps/docs`:

```sh
bun run generate
bun run test
bun run check
bun run build
```

`bun run check` runs `generate:check` (generated output is fresh), the TypeScript check,
`check:example-apps` (each guide app under `apps/docs/examples` with its own `tsconfig.json` and
`names-registry.d.ts`, so names one app declares do not clash with another's), `check:jsdoc`, `check:types` (page types), `check:inventory` (the page inventory and the thin-page
rule: under 20 lines needs `type: index` or a `thin-ok: reason` note in the row;
`bun run scripts/check-inventory.ts --write-lines` refreshes the `lines` column),
`check:components` (the component rules), `check:links` (`blume validate --strict` and repository
links) and `check:search`.
`bun run test` first runs `relkit check` on `apps/docs/examples/migrate` and `apps/docs/examples/orders-e2e`: their tests
start the app, and its names resolve through the generated manifest.
Stop a running dev server before `bun run build`, or build with `blume build --isolated`.

From the repository root, when a change touches anything outside `apps/docs`:

```sh
bun run prepush
```

Focused suites: `bun run test:docs` for the docs app, `bun run test:generator` when a change touches
`templates/` or `packages/create-relkit`, and `bun --cwd=apps/docs run test:installations` when a
change touches setup commands. `bun scripts/user-text.ts` checks spelling, banned terms and filler
words in user-facing text; `bun run lint` runs it. It also counts the words that
`apps/docs/data/vocabulary.json` disallows, per preferred term, and fails on each one with its
location. Take a term's meaning from that file. If a check cannot run, say which one and why;
do not claim it passed.

## Fast checks while editing pages

When several writers edit pages in one checkout, a full `bun run generate` rewrites outputs built
from every page: the app skill references, the template copies, package READMEs and the template
digest. Run it once, at the end. While editing pages, run these from `apps/docs` instead:

```sh
bun run scripts/generate.ts --snippets-only
bun run check:types && bun run check:components && bun run check:inline-code && bun run check:next-links
bun run check:links
bun run test
```

`--snippets-only` writes only the source-include copies; add `--check` to verify them. Skip
`generate:check` and `check:inventory` until the final regeneration: both fail on page edits by
design. A heading named in `apps/docs/data/derived-outputs.json` that a page renames or drops is
fixed in that file before the final `bun run generate`.

## How coding agents find this skill

The repository keeps skills in `.agents/skills`. Checked on 8 December 2026 against each tool's
documentation:

| Tool        | Project skill locations it reads                                                                                         | What this repository adds                                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | `.claude/skills/<name>/SKILL.md` in the launch directory and each parent up to the repository root; not `.agents/skills` | `.claude/skills/relkit-docs`, a symbolic link to `.agents/skills/relkit-docs`, and the `docs-writer` agent in `.claude/agents/docs-writer.md`, which preloads the skill |
| Codex       | `.agents/skills` in the working directory and each parent up to the repository root                                      | Nothing                                                                                                                                                                 |
| Cursor      | `.agents/skills` and `.cursor/skills`, plus `.claude/skills` and `.codex/skills` for compatibility                       | Nothing                                                                                                                                                                 |

Cursor reads both `.agents/skills` and `.claude/skills`, so it can list `relkit-docs` twice; both
entries are the same files. A checkout without symbolic link support gets a plain file in place of
the link, and Claude Code then does not find the skill; load it by reading
`.agents/skills/relkit-docs/SKILL.md`.
