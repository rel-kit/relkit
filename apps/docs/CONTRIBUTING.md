# Writing RelKit documentation

Read [`WRITING.md`](../../WRITING.md) first: it sets the product name, the voice and the terms
user-facing text does not use. This guide covers where a page goes, which type it has, the rules a
check enforces and how to verify a change.

## Which section a page belongs in

Start with the reader's task. One page serves one reader goal.

| The reader wants to                       | Section and folder                                   | Page type              |
| ----------------------------------------- | ---------------------------------------------------- | ---------------------- |
| Get a first app running                   | Learn, `content/docs/learn`                          | `quickstart`           |
| Build the Orders app step by step         | Learn, `content/docs/learn`                          | `tutorial`             |
| Understand an idea                        | Concepts, `content/docs/concepts`                    | `concept`              |
| See what a capability is and set it up    | Modules, `content/docs/modules/<capability>`         | `overview`             |
| Do one thing with a capability            | Modules, `content/docs/modules/<capability>`         | `how-to`               |
| Finish a complete task in an existing app | Guides, `content/guides/<topic>`                     | `how-to`               |
| Move from one release to the next         | Guides, `content/guides/upgrade`                     | `upgrade`              |
| Fix a problem                             | Beside the capability it belongs to                  | `troubleshooting`      |
| Look up an API, a command or an error     | Reference, `content/docs/api`, `content/docs/errors` | `reference`, generated |
| Choose among pages                        | The section's `index.mdx`                            | `index`                |
| Learn about RelKit itself                 | `content/docs`                                       | `project`              |

A page for an integration package, such as `@relkit/redis`, is an `overview` and follows the
integration variant at the end of the overview template. Blog posts keep `type: blog`, which is a
content type and not a page type.

## Page types and their templates

Every routed page outside the blog declares one `type` in its frontmatter. The allowed values live
in `lib/page-types.ts`, and `bun run check:types` fails on any other value. Copy the template for
the type, keep its sections in order and delete its comments.

| Type              | Template                                                                   | Sections, in order                                                                                   |
| ----------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `quickstart`      | [`page-templates/quickstart.mdx`](page-templates/quickstart.mdx)           | Outcome sentence; Before you begin; three numbered steps; Expected output; Next                      |
| `tutorial`        | [`page-templates/tutorial.mdx`](page-templates/tutorial.mdx)               | What you build; Starting state; numbered steps with the expected result; Recap; next chapter         |
| `how-to`          | [`page-templates/how-to.mdx`](page-templates/how-to.mdx)                   | Goal sentence; Before you begin; steps; Verify; Related                                              |
| `concept`         | [`page-templates/concept.mdx`](page-templates/concept.mdx)                 | What it is; Why it works this way; How it relates to its neighbours; Related tasks                   |
| `overview`        | [`page-templates/overview.mdx`](page-templates/overview.mdx)               | Definition; Example; Set up; What you can do; Limits; Reference                                      |
| `reference`       | [`page-templates/reference.mdx`](page-templates/reference.mdx)             | Generated. The template records the section order for an API symbol, a CLI command and an error code |
| `troubleshooting` | [`page-templates/troubleshooting.mdx`](page-templates/troubleshooting.mdx) | One heading per symptom; Cause; Fix                                                                  |
| `upgrade`         | [`page-templates/upgrade.mdx`](page-templates/upgrade.mdx)                 | Who must act; Run the migration; Breaking changes with before and after; Verify                      |
| `index`           | [`page-templates/index.mdx`](page-templates/index.mdx)                     | One or two sentences; cards for each destination                                                     |
| `project`         | [`page-templates/project.mdx`](page-templates/project.mdx)                 | Opening paragraph; one heading per question; Related                                                 |

Frontmatter fields:

| Field           | Required | Use                                                                   |
| --------------- | -------- | --------------------------------------------------------------------- |
| `title`         | Yes      | Sentence case. A how-to title starts with a verb                      |
| `description`   | Yes      | One sentence. Search and `llms.txt` show it                           |
| `type`          | Yes      | One page type from the table above                                    |
| `prerequisites` | No       | A list of what "Before you begin" needs                               |
| `related`       | No       | Site paths shown under "Related"                                      |
| `since`         | No       | The first version with the feature, as `0.11.0`                       |
| `labs`          | No       | `true` on a Labs feature page. It shows the Labs badge                |
| `sidebar.icon`  | No       | A lowercase Lucide icon name, such as `hard-drive`                    |
| `pagination`    | No       | `false` on an `index` page only. Every other page keeps its next link |

A page has one "Before you begin" block. It lists what the reader needs and links to the
capability's setup, which lives in the "Set up" section of that capability's overview. Do not
follow it with a second setup section. Pages written before this rule keep their **Pre-setup**
section until the task that moves them rewrites it.

## Add a page

From `apps/docs`, scaffold the page instead of copying a template by hand:

```sh
bun run docs:new how-to docs/build/cache/purge-a-key
```

The first argument is a page type from the table above (not `reference`, which is generated). The
second is the page path under `content`, without `.mdx`. The directory must be a Learn, Concepts,
Build, Run and operate, Integrations or Guides directory that already has a group in
`scripts/*-guide-catalog.ts` or `scripts/guide-catalog.ts`. The command:

- writes `content/<path>.mdx` from the type's template, with `type` set and a `TODO` title and
  description;
- adds the page and its source relation to the catalog that owns the directory;
- adds the page's row to `data/docs-inventory.csv` and its entry to
  `scripts/installation-coverage.json`;
- runs `bun run generate`, so the `meta.ts` files and related-page lists are current.

`bun run check` passes right after the command. It prints the one thing left for you: replace the
`TODO` title and description, follow the template, delete its comments, and set the `title` and
`lines` columns of the page's inventory row (`check:inventory` compares `lines` with the file, so
update it after each edit). The catalog lists the page last; move it to its place in the order.
A page directly under `content/docs` is listed by hand in `scripts/project-pages-catalog.ts`.

## Authoring rules

A check enforces each rule in this list. The check is named in brackets.

Pages and navigation:

- Give every page an allowed `type`. [`check:types`]
- Add the page to `scripts/guide-catalog.ts` or its capability catalog. The generator owns every
  `meta.ts` file and the related-page lists; never edit them by hand. [`generate:check`,
  `tests/navigation.test.ts`]
- Record the page's installation disposition in `scripts/installation-coverage.json`.
  [`tests/installation-coverage.test.ts`]
- Add the page's row to `data/docs-inventory.csv`. [`check:inventory`]
- Write at least 50 lines unless the page is `type: index`. A short page that must stay short
  starts its inventory `notes` with `thin-ok: ` and the reason. [`check:inventory`]
- Keep an old public URL in `redirects.json` as one permanent redirect to the final destination.
  [`tests/start-learning.test.ts` and `tests/documentation.test.ts`, for the retired URLs they
  list]
- Keep an existing anchor when you rename a heading. Links and anchors are validated.
  [`check:links`]

  ```md
  ## 2. Start the server [#start-the-server]
  ```

Text:

- Follow `WRITING.md`: the "RelKit" spelling, no internal process terms and none of the filler
  words it lists. [`bun scripts/user-text.ts`, run by `bun run lint`]
- Do not say that creating an app, installing the Inspector or starting the app turns on a separate
  tool or applies database migrations. [`tests/installation-inspector.test.ts`]

Code:

- Take code from a maintained example file with a source include. The `source` attribute names a
  repository file and, optionally, one unique named region. The include body names its generated
  copy inside the content root. [`generate:check`, `tests/source-snippets.test.ts`]

  ```md
  <include source="examples/commerce/src/services/assets/buckets/assets.bucket.ts" lang="ts" meta='title="src/services/assets/buckets/assets.bucket.ts"'>/_snippets/source/examples/commerce/src/services/assets/buckets/assets.bucket.ts</include>
  ```

  For `source="file.ts#region-name"`, use `file--region-name.ts` for the copy. Region markers are
  `// #region region-name` and `// #endregion region-name`. A missing, duplicate, incomplete or
  conflicting include fails generation.

- A fenced `ts` or `tsx` block in an authored page must either be an include of a tested example or
  carry `illustrative="true"` after its language, as in
  ` ```ts illustrative="true" title="relkit.config.ts" `. Write it as a quoted attribute: Blume
  reads a bare word after the language as the block's title. Use the marker only for code that cannot compile alone: a fragment of a longer file, a signature, a
  before and after on an upgrade page, or a line from a block the page already includes. A
  complete file belongs in `apps/docs/examples`, where `tsc` and `bun run test` check it, and the page
  includes it with `source="apps/docs/examples/..."`. The marker does not change how the block
  renders. `bun scripts/check-inline-code.ts --count` prints the totals per section.
  [`check:inline-code`, `tests/inline-code.test.ts`]

- Never edit `content/_snippets`, a generated API, CLI or error page, or generated metadata by
  hand. [`generate:check`]
- Examples use plain TypeScript and public RelKit APIs. [`tests/examples.test.ts`]
- Take installation commands from the generated installation includes, which carry the tested
  package versions. [`tests/installation-metadata.test.ts`, `tests/installation-guidance.test.ts`]
- Keep shared setup prose in `content/_setup` and its executable configuration in
  `examples/setup`. A page that introduces a descriptor links its capability's setup first.
  [`tests/module-setup.test.ts`, `tests/installation-entrypoints.test.ts`]
- The CLI module pages own terminal workflows and the CLI reference owns the generated command
  syntax. Do not copy an option table into an authored page. [`tests/cli-scaffolding.test.ts`]

Frontend companions:

- When a backend declaration generates a client API, show the frontend usage beside the backend
  example in that capability's pages and in its API reference entry, with the same ID, input and
  output. State it when a capability has no generated browser API. [`tests/api-frontend.test.ts`,
  `tests/api-markdown.test.ts`]
- Authored frontend companions live in `content/_frontend` and are reused through includes, with
  their declaration identities in `scripts/frontend-examples.ts`. They have no route and no
  navigation entry. [`tests/api-frontend.test.ts`]
- Only `examples/**/*.preview.*` files are standalone live previews; each supplies its own
  providers and a default component export. Other frontend samples are source includes.
  [`blume.config.ts`, `generate:check`]

Two decisions apply to every page and have no check yet; reviewers check them:

- App code imports `z` from `zod`, which is what every template generates. `s` from
  `relkit/schema` is the built-in builder; the Schemas concept page explains it once. The
  deprecated `z` export of `relkit/schema` does not appear in authored pages.
- Start a generated app with `bun run dev`. Write `relkit dev` only where a flag is needed and on
  the CLI reference.

### Presentation

Pick each component from the shape of the content. The
[component guide](page-templates/components.md) lists the component for each shape, what its
Markdown output contains, one example each and the rules that keep required content visible.
[`check:components`]

### Public API coverage

The generator reads every workspace package export map, then asks TypeScript for the exported
values and types. `scripts/documentation-catalog.ts` assigns supported packages their reference
pages; it is not the source of the coverage list. Generation fails on a new supported package
without a reference, an unresolved declaration target or a public symbol without a generated
contract. Named and default aliases and star re-exports resolve to their original declarations.
Packages described as internal and `/internal` leaves receive a visible disposition in the public
API directory. [`generate:check`, `tests/public-api-coverage.test.ts`]

For a new capability, add an authored usage page and its relationships to the guide catalog. Each
package needs an explanation with maintained examples. Add a focused executable example when no
existing example explains a new operation. API contracts come from source JSDoc
[`check:jsdoc`], CLI options from the command model and error pages from the diagnostics catalog
[`tests/error-pages.test.ts`]. Preserve declaration identity when an API has a legacy variant with
the same name.

## Verification

From `apps/docs`, run:

```sh
bun run generate
bun run test
bun run check
bun run build
```

`generate:check` verifies freshness without changing generated outputs, including
obsolete files. The strict build validates links, anchors, includes, and rendering.
Stop a running Blume dev server before building, or use `blume build --isolated`.
Preview locally with `bun run dev` on port 3001.

Run the documented commands against the maintained examples and the installation
harness when changing setup. Check both success and applicable rejection paths.
Record the package versions and environment tested. Rendering changes also need
browser checks for keyboard search, code copying, deep links, responsive navigation,
and Markdown output. Landing changes require comparison against its preserved
desktop/mobile, theme, reduced-motion, and animation baseline.

## Review tiers

How much review a docs change needs depends on what it changes. `.github/CODEOWNERS` requests the
maintainer for every path in the second tier.

| Tier       | The change                                                                                                                                                                                                | Needs                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Prose      | Wording, examples and fixes inside an existing page that keep its type, path, title and anchors                                                                                                           | Passing checks and one reviewer                                |
| Structural | A new page; navigation (`scripts/guide-catalog.ts`, `scripts/*-guide-catalog.ts`, `scripts/installation-coverage.json`); `redirects.json`; a generator or check under `scripts`; page templates and `lib` | Passing checks and approval from a maintainer (the code owner) |

A pull request that mixes both tiers is structural. Navigation and the `meta.ts` files are
generated: review the catalog change, not the generated output.

## Review a docs pull request

Run the `docs-writer` agent in review mode on every docs pull request and paste its filled review
checklist into the pull request description. The skill's
[review mode section](../../.agents/skills/relkit-docs/SKILL.md#review-mode) gives the prompt.
There is no CI step for it; the author runs it and the reviewer reads the result.

## Keep the `relkit-docs` skill current

The [`relkit-docs` skill](../../.agents/skills/relkit-docs/SKILL.md) holds this workflow for coding
agents. A pull request that changes `WRITING.md`, this guide, the page templates, the page types in
`lib/page-types.ts`, a script named under `package.json` scripts, or the generation pipeline
updates the skill (and the `docs-writer` agent, if it names the change) in the same pull request.
`tests/unit/docs-skill.test.ts` fails when the skill or the agent names a path, a `bun run` script
or a command that no longer exists.

## Agent readiness, the question set and the baseline

After `bun run build`, `bun run check:agent-readiness` serves `dist` with `blume preview` and
runs the pinned `afdocs` checker against it. It fails when the overall score falls below the P0-10
score in `data/afdocs-baseline.json`, or when a check ends worse than its P0-10 status. A deviation
the owner accepted is listed under `accepted` with its reason; remove the entry when the cause is
fixed. The CI docs job runs the same command. It fetches the pinned checker from the npm registry
and does not contact the live site; pass `--url` to check a site that is already served.

`evals/questions.yaml` holds 25 questions in the format of `blume eval`. Each `expected` fact is a
phrase from one of the question's `routes`, and `tests/eval-questions.test.ts` fails when a page no
longer states it. Change the page or the fact deliberately; do not weaken a fact to make the test
pass. Running the questions through an agent costs model usage, so `bun run eval:questions` does
nothing unless `RELKIT_DOCS_EVAL=1` is set with the owner's approval.

After each release, re-measure `data/docs-baseline.json`: run each measure's `command`, append a row
to `remeasurements` with the date, the release, the commit and the new value of each measure you
re-ran, and leave the original `measures` as the starting point. Record `afdocs-score` from a
`check:agent-readiness` run on the built site, and the question-set score only after an approved run.

## Agent readiness, the question set and the baseline

After `bun run build`, `bun run check:agent-readiness` serves `dist` with `blume preview` and
runs the pinned `afdocs` checker against it. It fails when the overall score falls below the P0-10
score in `data/afdocs-baseline.json`, or when a check ends worse than its P0-10 status. A deviation
the owner accepted is listed under `accepted` with its reason; remove the entry when the cause is
fixed. The CI docs job runs the same command. It fetches the pinned checker from the npm registry
and does not contact the live site; pass `--url` to check a site that is already served.

`evals/questions.yaml` holds 25 questions in the format of `blume eval`. Each `expected` fact is a
phrase from one of the question's `routes`, and `tests/eval-questions.test.ts` fails when a page no
longer states it. Change the page or the fact deliberately; do not weaken a fact to make the test
pass. Running the questions through an agent costs model usage, so `bun run eval:questions` does
nothing unless `RELKIT_DOCS_EVAL=1` is set with the owner's approval.

After each release, re-measure `data/docs-baseline.json`: run each measure's `command`, append a row
to `remeasurements` with the date, the release, the commit and the new value of each measure you
re-ran, and leave the original `measures` as the starting point. Record `afdocs-score` from a
`check:agent-readiness` run on the built site, and the question-set score only after an approved run.

## Platform patches

Blume 2.2.5 has a small Bun patch in `patches/blume@2.2.5.patch` that displays existing search
breadcrumbs. Keep it until upstream renders section context; browser tests cover the result.

The `@effect/docgen` 4.0.1 patch adds TSX/MTS/CTS discovery and sorts source paths before
TypeScript inference. Keep it until upstream supports those extensions and deterministic input
order; React references and read-only freshness checks depend on it.
