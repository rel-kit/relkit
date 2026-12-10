# Writing RelKit documentation

This guide is the one home of the page shape and voice rules for the docs site: every page and
partial under `apps/docs/content`. It also covers where a page goes, which type it has, the rules a
check enforces and how to verify a change. [`WRITING.md`](../../WRITING.md) sets the product name
and the terms no user-facing text uses.

The voice below is for docs pages and partials only. Error messages, CLI help, READMEs and the
changelog keep the rules in `WRITING.md`.

## Shape and voice

The style is called "Code first + Caveman". A reader comes for one answer; give it in the first
screen and stop.

### Shape: code first

1. **Line one:** what the page does. One line.
2. **Code:** only the lines that matter, taken from a tested file with a
   [focused snippet](#focused-snippets).
3. **Options in a table.** Never in prose.
4. **The result:** what the reader sees. Status, output or file.
5. **Good to know:** at most five bullets under `## Good to know`. Everything else leaves the page.

### Voice: caveman

- Small words. Short lines. Fragments are fine: "No `store` = memory counters. Dev only."
- No filler. No "is not X" lines: say what it is, or give the instruction.
- Never repeat in prose what the code shows. No "`limit: 20` permits twenty requests".
- Exact, never simplified: code, API names, error codes, CLI commands, file paths and numbers.
- Second person, present tense. No "simply", "just", "easy", "obviously" and no exclamation marks.
- Concept and tutorial pages keep some prose, in the same voice. A table cannot teach an idea.

### Never

- Never invent a fact. Never change a fact. Check a doubtful one against the source.
- Never drop a caveat about data loss, an auth bypass or a leaked secret. It stays as a "Good to
  know" bullet, and it goes first.
- Never drop a fact silently. A fact cut from a page goes in the change's notes or pull request
  under "Cut facts" (page, one line), so a reviewer can restore it or move it to reference.
- Never drop a fact that `evals/questions.yaml` or a test under `tests` asserts. It stays on the
  page, in the new voice.

### Noise checklist

Read the page once for each habit. Each one is a line to cut or rewrite.

| Habit                      | Looks like                                          | Do instead                                         |
| -------------------------- | --------------------------------------------------- | -------------------------------------------------- |
| Says what a thing is not   | "Transport policy, not authentication."             | Say what it is, or the instruction.                |
| Edge case in the main path | A paragraph on replicas before the basic example    | Basic answer first. Edge case to Good to know.     |
| Whole file as the example  | A 33-line route file where 13 lines matter          | A focused snippet of the lines that matter.        |
| Prose repeats the code     | "`limit: 20` permits twenty requests."              | Cut it. Explain only what the code cannot say.     |
| Big words                  | "provenance", "deployment-wide quota", "invocation" | Small words: "who sent it", "all servers", "call". |

### Before and after

The approved sample. The old page had about 600 words of prose; this one has about 100.

Before:

```md
Set a route's `rateLimit` to bound requests for a particular key during a time window. Matching
HTTP middleware runs first; the route limiter then runs before input mapping and function
invocation. Rate limiting is transport policy, not authentication or a guarantee that a business
operation executes once.

`limit: 20` permits twenty requests per `windowMs: 60_000` for each `x-customer-email` value.
```

After: [`content/docs/build/routes/rate-limits.mdx`](content/docs/build/routes/rate-limits.mdx).
[`content/docs/build/cache/read-write.mdx`](content/docs/build/cache/read-write.mdx) is the second
gold example, with several steps.

### Headings, titles and labels

- The page title (`title`) keeps its form: sentence case, a how-to starts with a verb.
- `sidebar.label` is a short noun for the sidebar, such as `Rate limiting`. Set it when the title
  is longer than three words.
- `description` stays one full plain sentence: search, `llms.txt` and link previews show it.
- A page needs no heading before its first code block. Use `##` headings only where the reader
  scans: numbered steps, `Set up`, `What you can do`, `Good to know`, one per symptom.
- Keep an existing anchor when you rename or drop a heading: `## Good to know [#limits]`.

## Which section a page belongs in

Start with the reader's task. One page serves one reader goal. The Docs sidebar runs Getting started,
The basics, Digging deeper, Develop and ship, then More; `scripts/sidebar-catalog.ts` lists its
groups in order.

| The reader wants to                       | Sidebar group                                            | Folder                                        | Page type              |
| ----------------------------------------- | -------------------------------------------------------- | --------------------------------------------- | ---------------------- |
| Get a first app running                   | Getting started                                          | `content/docs/learn`                          | `quickstart`           |
| Build the Orders app step by step         | Getting started > Tutorial: Orders API                   | `content/docs/learn`                          | `tutorial`             |
| Understand an idea                        | The basics > Core concepts                               | `content/docs/concepts`                       | `concept`              |
| See what a capability is and set it up    | The capability's group, such as The basics > Routes      | `content/docs/build/<capability>`             | `overview`             |
| Do one thing with a capability            | The capability's group                                   | `content/docs/build/<capability>`             | `how-to`               |
| Test one capability                       | Develop and ship > Testing                               | `content/docs/build/<capability>/testing.mdx` | `how-to`               |
| Connect one integration package           | The topic's group, after its own pages, such as Database | `content/docs/integrations`                   | `overview`             |
| Run, debug or deploy the app              | Develop and ship > Development, Testing or Deployment    | `content/docs/operate`                        | `how-to`               |
| Finish a complete task in an existing app | More > Guides                                            | `content/guides/<topic>`                      | `how-to`               |
| Move from one release to the next         | More > Upgrading                                         | `content/guides/upgrade`                      | `upgrade`              |
| Fix a problem                             | Beside the capability it belongs to                      | That capability's folder                      | `troubleshooting`      |
| Look up an API, a command or an error     | API reference tab, Reference                             | `content/docs/api`, `content/docs/errors`     | `reference`, generated |
| Choose among pages                        | The group's own row                                      | The folder's `index.mdx`                      | `index`                |
| Learn about RelKit itself                 | More > About                                             | `content/docs`                                | `project`              |

A page in a capability, concept, tutorial, upgrade or guide folder joins its group through the
folder's catalog (`scripts/*-guide-catalog.ts`, `scripts/guide-catalog.ts`). Getting started, the
Development and Deployment groups, integration pages and About list their pages by hand: add the
route to `scripts/sidebar-catalog.ts` in its place. A sidebar label has at most three words; set
`sidebar.label` when the title is longer. `tests/sidebar-labels.test.ts` fails on a page that is in
the sidebar twice or not at all.

A page for an integration package, such as `@relkit/redis`, is an `overview` and follows the
integration variant at the end of the overview template. Blog posts keep `type: blog`, which is a
content type and not a page type.

## Page types and their templates

Every routed page outside the blog declares one `type` in its frontmatter. The allowed values live
in `lib/page-types.ts`, and `bun run check:types` fails on any other value. Copy the template for
the type, keep its shape and delete its comments. Word targets count prose only, not code or
tables. They guide; a page may run longer when every line earns its place.

| Type                    | Template                                                                   | Shape                                                                                                      | Prose      |
| ----------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------- |
| `how-to`                | [`page-templates/how-to.mdx`](page-templates/how-to.mdx)                   | Line one; optional `Needs:` line; code; options table; result; Good to know                                | about 150  |
| `overview`              | [`page-templates/overview.mdx`](page-templates/overview.mdx)               | Line one; smallest working example; Set up; What you can do (link table); Good to know                     | about 200  |
| `overview`, integration | [`page-templates/overview.mdx`](page-templates/overview.mdx), last block   | Line one; install; config code; options table; result; Good to know                                        | about 200  |
| `quickstart`            | [`page-templates/quickstart.mdx`](page-templates/quickstart.mdx)           | Line one; three numbered steps, commands first; expected output; next link                                 | about 120  |
| `tutorial`              | [`page-templates/tutorial.mdx`](page-templates/tutorial.mdx)               | Line one with the starting point; numbered steps, each one line why, code, what you see; next chapter line | about 250  |
| `concept`               | [`page-templates/concept.mdx`](page-templates/concept.mdx)                 | Definition in one or two lines; small code, table or tree; how it ties to its neighbours                   | about 300  |
| `troubleshooting`       | [`page-templates/troubleshooting.mdx`](page-templates/troubleshooting.mdx) | One heading per symptom; `Cause:` one line; `Fix:` one line and the command                                | none       |
| `upgrade`               | [`page-templates/upgrade.mdx`](page-templates/upgrade.mdx)                 | Who must act; run the migration; each change before and after; verify                                      | none       |
| `index`                 | [`page-templates/index.mdx`](page-templates/index.mdx)                     | Line one; cards                                                                                            | about 40   |
| `project`               | [`page-templates/project.mdx`](page-templates/project.mdx)                 | Line one; one heading per question; tables over prose                                                      | half today |
| `reference`             | [`page-templates/reference.mdx`](page-templates/reference.mdx)             | Generated. The template records the section order for an API symbol, a CLI command and an error code       | none       |

A page for an integration package, such as `@relkit/redis`, is an `overview` and follows the
integration block at the end of the overview template. Blog posts keep `type: blog`, a content
type and not a page type; blog posts and the changelog are not rewritten in this style.

A page has no "Before you begin" block and no second setup section. When a task cannot work without
setup, the line after line one says so and links the setup, which lives in the `Set up` section of
the capability's overview:

```md
Needs: a `cache` entry in `relkit.config.ts`. See [Cache setup](/docs/build/cache#pre-setup).
```

Frontmatter fields:

| Field           | Required | Use                                                                          |
| --------------- | -------- | ---------------------------------------------------------------------------- |
| `title`         | Yes      | Sentence case. A how-to title starts with a verb                             |
| `description`   | Yes      | One full plain sentence. Search, `llms.txt` and link previews show it        |
| `type`          | Yes      | One page type from the table above                                           |
| `sidebar.label` | No       | A short noun for the sidebar, such as `Rate limiting`                        |
| `sidebar.icon`  | No       | A lowercase Lucide icon name, such as `hard-drive`                           |
| `related`       | No       | Site paths shown under "Related"                                             |
| `since`         | No       | The first version with the feature, as `0.11.0`                              |
| `labs`          | No       | `true` on a Labs feature page. It shows the Labs badge                       |
| `pagination`    | No       | `false` on an `index` page only. Every other page keeps its next link        |
| `prerequisites` | No       | Not shown on the page. Older pages carry it; write the `Needs:` line instead |

## Add a page

From `apps/docs`, scaffold the page instead of copying a template by hand:

```sh
bun run docs:new how-to docs/build/cache/purge-a-key
```

The first argument is a page type from the table above (not `reference`, which is generated). The
second is the page path under `content`, without `.mdx`. The directory must be one of the folders
in the table above that already has a group in `scripts/*-guide-catalog.ts` or
`scripts/guide-catalog.ts`. The command:

- writes `content/<path>.mdx` from the type's template, with `type` set and a `TODO` title and
  description;
- adds the page and its source relation to the catalog that owns the directory;
- adds the page's row to `data/docs-inventory.csv` and its entry to
  `scripts/installation-coverage.json`;
- runs `bun run generate`, so the related-page lists are current.

`bun run check` passes right after the command. It prints the one thing left for you: replace the
`TODO` title and description, follow the template, delete its comments, and set the `title` column
of the page's inventory row. `check:inventory` compares the `lines` column with the file; after an
edit, `bun run scripts/check-inventory.ts --write-lines` sets it for every row. The catalog lists
the page last; move it to its place in the order. A page in a group listed by hand also needs its
route in `scripts/sidebar-catalog.ts`.
A page directly under `content/docs` is listed by hand in `scripts/project-pages-catalog.ts` and in
the About group of `scripts/sidebar-catalog.ts`.

## Authoring rules

A check enforces each rule in this list. The check is named in brackets.

Pages and navigation:

- Give every page an allowed `type`. [`check:types`]
- Add the page to `scripts/guide-catalog.ts` or its capability catalog, and to
  `scripts/sidebar-catalog.ts` when its group lists pages by hand. The generator owns every
  sidebar and the related-page lists; never edit them by hand.
  [`generate:check`, `tests/navigation.test.ts`, `tests/sidebar-labels.test.ts`]
- Record the page's installation disposition in `scripts/installation-coverage.json`.
  [`tests/installation-coverage.test.ts`]
- Add the page's row to `data/docs-inventory.csv`. [`check:inventory`]
- Write at least 20 lines, frontmatter included, unless the page is `type: index`. A shorter page
  that must stay short starts its inventory `notes` with `thin-ok: ` and the reason.
  [`check:inventory`, `tests/thin-pages.test.ts`]
- Keep an old public URL in `redirects.json` as one permanent redirect to the final destination.
  [`tests/start-learning.test.ts` and `tests/documentation.test.ts`, for the retired URLs they
  list]
- Keep an existing anchor when you rename or drop a heading: put it on the heading that now holds
  the content. Links and anchors are validated. [`check:links`]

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
  repository file and, optionally, one named region. The include body names its generated copy
  inside the content root. Show only the lines that matter: use a
  [focused snippet](#focused-snippets). [`generate:check`, `tests/source-snippets.test.ts`]

  ```md
  <include source="examples/commerce/src/services/assets/buckets/assets.bucket.ts" lang="ts" meta='title="src/services/assets/buckets/assets.bucket.ts"'>/_snippets/source/examples/commerce/src/services/assets/buckets/assets.bucket.ts</include>
  ```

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

### Focused snippets

A focused snippet is the lines of a tested file that matter, cut out by region markers. The copy
is regenerated from the file, so it cannot drift.

1. Mark the lines in the source file. A marker is a whole line: `// #region <name>` and
   `// #endregion <name>`. Name it for what it shows, in kebab-case: `rate-limit`, `get-or-set`.
2. To skip lines inside, close the region and open it again with the same name. The parts join in
   file order.
3. Include it with `source="<file>#<name>"`. The copy is `<file without extension>--<name>.<ext>`
   under `/_snippets/source/`.
4. Run `bun run generate`, or `bun run scripts/generate.ts --snippets-only`, which writes only the
   copies under `content/_snippets/source` in about a second.

```ts title="examples/commerce/src/routes/orders/route.ts"
export default defineServiceRoutes(orders, {
  GET: "searchOrders",
  // #region rate-limit
  POST: {
    member: "createOrder",
    // #endregion rate-limit
    request: http.input({ ... }),
    // #region rate-limit
    rateLimit: { ... },
  },
  // #endregion rate-limit
});
```

```md
<include
source="examples/commerce/src/routes/orders/route.ts#rate-limit"
lang="ts"
meta='title="src/routes/orders/route.ts"'

>

/_snippets/source/examples/commerce/src/routes/orders/route--rate-limit.ts
</include>
```

The snippet shows `POST`, `member` and `rateLimit`, and drops `request` and the other routes. It
is dedented to its least indented line. A full-file include of the same file never shows the
markers. Markers work in TypeScript and JavaScript files (`//` comments) only. A missing or
unbalanced marker, an output path outside `/_snippets/source/`, or two pages naming one copy for
different sources fails generation.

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

| Tier       | The change                                                                                                                                                                                                                              | Needs                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Prose      | Wording, examples and fixes inside an existing page that keep its type, path, title and anchors                                                                                                                                         | Passing checks and one reviewer                                |
| Structural | A new page; navigation (`scripts/guide-catalog.ts`, `scripts/*-guide-catalog.ts`, `scripts/sidebar-catalog.ts`, `scripts/installation-coverage.json`); `redirects.json`; a generator or check under `scripts`; page templates and `lib` | Passing checks and approval from a maintainer (the code owner) |

A pull request that mixes both tiers is structural. The sidebar is built from the catalogs: review
the catalog change, not the generated output.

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

## Platform patches

Blume 2.2.5 has a small Bun patch in `patches/blume@2.2.5.patch` that displays existing search
breadcrumbs. Keep it until upstream renders section context; browser tests cover the result.

The `@effect/docgen` 4.0.1 patch adds TSX/MTS/CTS discovery and sorts source paths before
TypeScript inference. Keep it until upstream supports those extensions and deterministic input
order; React references and read-only freshness checks depend on it.
