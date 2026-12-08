# Page types

Every routed page outside the blog declares one `type` in its frontmatter. The allowed values live
in `apps/docs/lib/page-types.ts`, and `bun run check:types` in `apps/docs` fails on any other
value. Copy the template for the type from `apps/docs/page-templates`, keep its sections in order
and delete its comments.

| Type              | Template                                       |
| ----------------- | ---------------------------------------------- |
| `quickstart`      | `apps/docs/page-templates/quickstart.mdx`      |
| `tutorial`        | `apps/docs/page-templates/tutorial.mdx`        |
| `how-to`          | `apps/docs/page-templates/how-to.mdx`          |
| `concept`         | `apps/docs/page-templates/concept.mdx`         |
| `overview`        | `apps/docs/page-templates/overview.mdx`        |
| `reference`       | `apps/docs/page-templates/reference.mdx`       |
| `troubleshooting` | `apps/docs/page-templates/troubleshooting.mdx` |
| `upgrade`         | `apps/docs/page-templates/upgrade.mdx`         |
| `index`           | `apps/docs/page-templates/index.mdx`           |
| `project`         | `apps/docs/page-templates/project.mdx`         |

An integration page, such as the one for `@relkit/redis`, is an `overview`; its sections are the
integration variant at the end of the overview template. Reference pages are generated: their
template records the section order and is not copied into `content`.

Every routed page has one type, and each type has one skeleton.

## Frontmatter

```yaml
---
title: Define a cache # unique across the site; sentence case
description: Create a typed cache and register it in your app. # one sentence; used in search and llms.txt
type: how-to # required; see the table below
prerequisites: # optional; shown in "Before you begin"
  - A RelKit app (see the Quickstart)
related: # optional; site paths shown under "Related"
  - /docs/api/cache
since: 0.11.0 # optional; first version with this feature
labs: true # existing field; Labs features only
sidebar:
  icon: database # existing field
---
```

Allowed `type` values: `quickstart`, `tutorial`, `how-to`, `concept`, `overview`, `reference`,
`troubleshooting`, `upgrade`, `index`, `project`.

## Skeletons

| Type                    | Sections, in order                                                                                                                | Rules                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| quickstart              | Outcome sentence; Before you begin; three numbered steps; expected output; Next                                                   | One command form; default template with no prompts; nothing optional on the page                                   |
| tutorial                | What you build; Starting state; numbered steps, each with a file-labelled code block and the expected result; Recap; Next chapter | No forward references; every step is covered by the tutorial runtime check                                         |
| how-to                  | Goal sentence; Before you begin; steps (the `relkit add` command first, then the source); Verify; Related                         | One task per page; title starts with a verb; no explanation longer than two sentences, link to the concept instead |
| concept                 | What it is; Why it works this way; How it relates to its neighbours; Related tasks                                                | No numbered procedures; no setup                                                                                   |
| overview                | One-paragraph definition; minimal complete example with imports; Set up; What you can do (links to how-tos); Limits; Reference    | One per capability; title is the package noun; Labs badge where set                                                |
| reference (API symbol)  | Signature; Parameters; Returns; Throws, linked to error codes; Example; Notes; Since                                              | Generated; public symbols only; headings are symbol names                                                          |
| reference (CLI command) | Synopsis; Options table; Examples; Exit codes and `--json` shape; Related errors                                                  | Generated from the help model                                                                                      |
| reference (error code)  | Code and exact message; What happened; What to do; Example fix; See also                                                          | Generated from the diagnostics catalog; URL never changes                                                          |
| troubleshooting         | One heading per symptom, phrased as the reader sees it; Cause; Fix                                                                | No headings that name internals                                                                                    |
| upgrade                 | Who must act; Automated path with `relkit migrate`; each breaking change with before and after; Verify                            | One page per release; built from changelog entries                                                                 |

## Components by content shape

Task P1-13 checks each row against the installed Blume version before it becomes a rule. "In use"
means authored pages use the component today. Before using a component marked "No", confirm it in
`apps/docs/node_modules/blume/docs`.

| Content shape                                                    | Component                                                          | In use | Notes                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ | ------ | ----------------------------------------------------------------- |
| Ordered procedure                                                | `Steps`, `Step`                                                    | Yes    | Keep numbered headings and anchors inside each step               |
| Prerequisite, note, warning                                      | `Callout`                                                          | Yes    | One "Before you begin" callout per page                           |
| Choice of destinations                                           | `CardGroup`, `Card`                                                | Yes    | Index pages, Next and Related blocks                              |
| Visual chooser, such as the five templates                       | `Tile` in `Columns`                                                | No     | One tile per option with what it contains                         |
| Alternative setups with prose, such as providers                 | `Tabs`, `Tab`                                                      | Yes    | Alternatives only; every tab must appear in Markdown              |
| One section that differs by audience or template                 | `View`                                                             | No     | The platform's Markdown output includes every view under its name |
| The same code in variants: backend and frontend, package manager | `CodeGroup`                                                        | No     | Replaces stacked blocks; each block stays an include              |
| File and folder layout                                           | `Tree`, or the list-based file tree                                | No     | App layout under `src/services`, `src/routes`, `.relkit`          |
| Before and after code                                            | `Diff`                                                             | No     | Upgrade guides, tutorial steps that edit a file                   |
| Options, props, config keys                                      | `TypeTable`                                                        | No     | Replaces option, type, default pipe tables                        |
| The same, generated from a TypeScript type                       | `AutoTypeTable`                                                    | No     | Configuration reference and API option objects                    |
| HTTP request and response fields                                 | `ParamField`, `ResponseField`, `RequestExample`, `ResponseExample` | No     | Route pages and guides that call an endpoint                      |
| Status label: Labs, Since, Deprecated, Removed                   | `Badge`                                                            | Yes    | One meaning per colour variant                                    |
| Glossary term on first use                                       | `Tooltip`                                                          | No     | Text comes from the glossary data                                 |
| One optional detail                                              | `Expandable`                                                       | No     | Never required content                                            |
| Several optional details                                         | `Accordion`, `AccordionItem`                                       | Yes    | Never steps, warnings or prerequisites                            |
| Screenshot with a caption                                        | `Frame`                                                            | No     | Inspector and dashboard images, with alt text                     |
| Set-aside supporting content                                     | `Panel`                                                            | No     | Use sparingly; not for warnings                                   |
| Side-by-side blocks                                              | `Columns`, `Column`                                                | No     | Layout only                                                       |
| Live preview of an example with its source                       | `Component`                                                        | No     | `blume.config.ts` already sets an examples glob                   |
| A prompt to copy into a coding agent                             | `Prompt`                                                           | No     | Workflow pages only                                               |
| Content for the web only or for agent Markdown only              | `Visibility`                                                       | No     | Navigation aids and decoration only                               |
| Comparison across items                                          | Pipe table                                                         | Yes    | Stays a table                                                     |

Not planned for use: `YouTube`, `Color`, and the GitHub info card; no content calls for them.

## Rules for every page

- State prerequisites and versions on the page; do not rely on the reader having read another page.
- Every code block is complete: imports included, labelled with its file path or "Terminal".
- Say what the reader should see after each command.
- One name per concept, from the glossary.
- Nothing a reader needs is only inside a collapsed accordion or an image.
- Headings describe their content and are unique within the page; no "Overview" or "Introduction"
  headings inside a page.
- State what is removed or not supported in plain words, with the replacement.
- Keep a page under 50,000 characters of Markdown; split before that.
- One "Before you begin" block per page. It links to the capability's setup; no second setup
  section follows it.
- App code imports `z` from `zod`. `s` from `relkit/schema` is the built-in builder, explained once
  on the Schemas concept page. The deprecated `z` export of `relkit/schema` does not appear in
  authored pages.
- Start a generated app with `bun run dev`; write `relkit dev` only where a flag is needed and on
  the CLI reference.
- Set `pagination: false` on `index` pages only.
