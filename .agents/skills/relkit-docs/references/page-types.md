# Page types

Every routed page outside the blog declares one `type` in its frontmatter. The allowed values live
in `apps/docs/lib/page-types.ts`, and `bun run check:types` in `apps/docs` fails on any other
value. Start a page with `bun run docs:new <type> <path>`; it copies the template for the type from
`apps/docs/page-templates`. Keep the template's shape and delete its comments. The shape and word
target of each type are in the "Page types and their templates" table of
`apps/docs/CONTRIBUTING.md`; every type follows the [style](style.md).

| Type              | Template                                       | Shape                                                                          |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------------------------------ |
| `how-to`          | `apps/docs/page-templates/how-to.mdx`          | Line one; optional `Needs:` line; code; options table; result; Good to know    |
| `overview`        | `apps/docs/page-templates/overview.mdx`        | Line one; smallest example; Set up; What you can do (link table); Good to know |
| `quickstart`      | `apps/docs/page-templates/quickstart.mdx`      | Line one; three numbered steps, commands first; expected output; next link     |
| `tutorial`        | `apps/docs/page-templates/tutorial.mdx`        | Line one and starting point; numbered steps: one line why, code, what you see  |
| `concept`         | `apps/docs/page-templates/concept.mdx`         | Definition in one or two lines; small code, table or tree; neighbours table    |
| `troubleshooting` | `apps/docs/page-templates/troubleshooting.mdx` | One heading per symptom; `Cause:` one line; `Fix:` one line and the command    |
| `upgrade`         | `apps/docs/page-templates/upgrade.mdx`         | Who must act; run the migration; each change before and after; verify          |
| `index`           | `apps/docs/page-templates/index.mdx`           | Line one; cards                                                                |
| `project`         | `apps/docs/page-templates/project.mdx`         | Line one; one heading per question; tables over prose                          |
| `reference`       | `apps/docs/page-templates/reference.mdx`       | Generated; the template records the section order                              |

An integration page, such as the one for `@relkit/redis`, is an `overview`; its shape is the
integration block at the end of the overview template: line one, install, config code, options
table, result, Good to know. Reference pages are generated: their template records the section
order and is not copied into `content`.

## Frontmatter

```yaml
---
title: Define a cache # unique across the site; sentence case; a how-to starts with a verb
description: Create a typed cache and register it in your app. # one full sentence; search and llms.txt show it
type: how-to # required; see the table below
related: # optional; site paths shown under "Related"
  - /docs/api/cache
since: 0.11.0 # optional; first version with this feature
labs: true # existing field; Labs features only
sidebar:
  label: Caching # optional; a short noun for the sidebar
  icon: database # existing field
---
```

Allowed `type` values: `quickstart`, `tutorial`, `how-to`, `concept`, `overview`, `reference`,
`troubleshooting`, `upgrade`, `index`, `project`.

## Generated reference skeletons

| Type                    | Sections, in order                                                                   | Rules                                                     |
| ----------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| reference (API symbol)  | Signature; Parameters; Returns; Throws, linked to error codes; Example; Notes; Since | Generated; public symbols only; headings are symbol names |
| reference (CLI command) | Synopsis; Options table; Examples; Exit codes and `--json` shape; Related errors     | Generated from the help model                             |
| reference (error code)  | Code and exact message; What happened; What to do; Example fix; See also             | Generated from the diagnostics catalog; URL never changes |

## Components by content shape

Each content shape has one component. The catalog, with each component's status against the
installed Blume version and one example each, is `apps/docs/page-templates/components.md`; see
[components](components.md) for the short form. The page templates already use the components
their type calls for.

## Rules for every page

- Follow the [style](style.md): line one, code, options table, result, Good to know.
- Code comes from a tested file, cut to the lines that matter with a region. Label every block
  with its file path or "Terminal".
- Show what the reader sees: status, output or file.
- A task that fails without setup has a `Needs:` line that links the capability's `#pre-setup`
  section. No "Before you begin" block, no second setup section.
- One name per concept, from the glossary.
- Nothing a reader needs is only inside a collapsed accordion or an image.
- Headings are few, describe their content and are unique within the page; no "Overview" or
  "Introduction" headings inside a page. Keep an anchor other pages link to.
- State what is removed or not supported in plain words, with the replacement.
- Keep a page under 50,000 characters of Markdown; split before that.
- App code imports `z` from `zod`. `s` from `relkit/schema` is the built-in builder, explained once
  on the Schemas concept page. The deprecated `z` export of `relkit/schema` does not appear in
  authored pages.
- Start a generated app with `bun run dev`; write `relkit dev` only where a flag is needed and on
  the CLI reference.
- Set `pagination: false` on `index` pages only.
