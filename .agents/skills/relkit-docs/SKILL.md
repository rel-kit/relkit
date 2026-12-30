---
name: relkit-docs
description: Write and review RelKit user-facing text with the docs pipeline this repository uses. Use for any change to apps/docs (pages, catalogs, redirects, generators), any README.md, WRITING.md, CONTRIBUTING.md, CHANGELOG.md, template READMEs, skill references under .agents/skills and templates/default/v1/*/.agents/skills, CLI help text, CLI and runtime error messages, and the error catalog in packages/relkit/src/diagnostics/codes. Also use to review a diff that touches any of these.
---

# RelKit docs

The docs site in `apps/docs` runs on Blume, a Markdown-first framework on Astro. It is not
Next.js or Fumadocs; ignore guidance written for those.

Read both of these before the first edit, every session:

- [`apps/docs/CONTRIBUTING.md`](../../../apps/docs/CONTRIBUTING.md): the page shape and voice
  ("Code first + Caveman"), page types, focused snippets, includes, catalogs, components, public
  API coverage and verification. It is the one home of the docs style.
- [`WRITING.md`](../../../WRITING.md): product name, banned terms, messages and changelog format,
  and the voice for READMEs, CLI help and error messages.

Then read [the style reference](references/style.md) before you write or review a docs page: the
shape, the noise checklist, the never-list, the cut-fact rule and the approved before and after.

When this skill, `WRITING.md` and `apps/docs/CONTRIBUTING.md` disagree, the two repository files
win. Report the conflict instead of resolving it silently.

## Scope

- Docs pages in `apps/docs/content` (every Docs sidebar section, the guides and the blog) and the
  generators, catalogs and redirects under `apps/docs`.
- Repository Markdown a user reads: `README.md`, package and template READMEs, `CHANGELOG.md`,
  `WRITING.md`, `CONTRIBUTING.md`, `apps/docs/CONTRIBUTING.md`.
- Skill text: `.agents/skills/relkit` (the app skill and its only hand-edited copy; `bun
scripts/sync-app-skill.ts` copies it into every template under
  `templates/default/v1/*/.agents/skills/relkit`), `.agents/skills/relkit-deploy` and this skill.
- CLI help and messages in `packages/cli/src` and `packages/create-relkit/src`, and the error
  catalog in `packages/relkit/src/diagnostics/codes`. Messages follow "Messages" in `WRITING.md`, and
  `bun scripts/error-presentation.ts` checks how code prints and raises them.

## Workflow

1. Identify the reader and the page type. Pick one type from
   [page types](references/page-types.md); one page serves one reader goal. Every docs page uses
   the [style](references/style.md): line one, code, options table, result, Good to know.
2. For a new page, run `bun run docs:new <type> <path>` from `apps/docs`, for example
   `bun run docs:new how-to docs/build/cache/purge-a-key`. It copies the template from
   `apps/docs/page-templates`, sets `type`, registers the page in its catalog, the inventory and
   the installation coverage, and runs `bun run generate`. Follow the template's sections in
   order, and replace the `TODO` title and description. Do not copy a template by hand.
3. Find the tested example file that shows the code, or add one, and include it with
   `<include source="...">`. Show only the lines that matter: mark them with
   `// #region <name>` and `// #endregion <name>` in the file and include `<file>#<name>`
   (the "Focused snippets" section of `apps/docs/CONTRIBUTING.md`). Do not paste code that an
   include can supply.
4. Place the page in its sidebar group (the "Which section a page belongs in" table of
   `apps/docs/CONTRIBUTING.md`) through the catalogs in `apps/docs/scripts`: `guide-catalog.ts` and
   the `*-guide-catalog.ts` files, plus `sidebar-catalog.ts` for Getting started, Development,
   Deployment, integration pages and About, which list their pages by hand. Record its installation disposition in `apps/docs/scripts/installation-coverage.json`.
5. Add a redirect in `apps/docs/redirects.json` for any changed URL, pointing straight at the final
   URL. Update older entries so that no redirect chains.
6. Run the noise checklist from [style](references/style.md) on every page you touched, and log
   each cut fact under "Cut facts" (page, one line).
7. Run the checks in [pipeline](references/pipeline.md) and record their results.
8. Fill in the [review checklist](references/review-checklist.md) and paste it into the pull
   request.

## Review mode

Run the `docs-writer` agent in review mode on every docs pull request, then paste its filled
checklist into the pull request description. In Claude Code, from the branch with the change:

```text
Use the docs-writer agent in review mode on `git diff main...HEAD`. Fill in the review checklist
and list what you could not check.
```

In another coding agent, load this skill, read `git diff main...HEAD` against
[the review checklist](references/review-checklist.md) and do not edit files. Review mode reports
findings by file and line and ends with the checklist; the author fixes the findings, reruns the
checks and pastes the final checklist. No CI step runs it.

Changes to navigation, `apps/docs/redirects.json`, `apps/docs/scripts`, the templates or a new page are
structural: they need a maintainer's approval, which `.github/CODEOWNERS` requests. The tiers are
in `apps/docs/CONTRIBUTING.md`.

## Keep this skill current

A pull request that changes `WRITING.md`, `apps/docs/CONTRIBUTING.md`, a page template, the page
types in `apps/docs/lib/page-types.ts`, a docs script in `apps/docs/package.json` or the
generation pipeline updates this skill, its references and the `docs-writer` agent in the same pull
request. `tests/unit/docs-skill.test.ts` fails when the skill or the agent names a path or a
`bun run` script that no longer exists; fix the name, do not weaken the test.

## Hard rules

- Never edit generated files; change the generator, catalog or source and regenerate.
- No inline code where an include of a tested example file is possible. A fenced `ts` or `tsx`
  block that cannot compile alone (a fragment, a signature, a before and after) carries
  `illustrative="true"` after its language; `bun run check:inline-code` fails on any other fence.
- One name per concept; use the name the rest of the docs already use.
- Line one says what the page does; the page shows the result the reader sees. A task that fails
  without setup says so in a `Needs:` line that links the capability's setup.
- Never invent or change a fact. Never drop a security or data-loss caveat, or a fact the tests or
  `apps/docs/evals/questions.yaml` assert. Log every other cut fact.
- A breaking change of Core links its section of the migration guide from its changelog line, as
  `WRITING.md` describes; `bun scripts/breaking-migrations.ts` checks it.

## References

- [Style](references/style.md): Code first + Caveman, the noise checklist, the never-list and the
  approved before and after. Gold examples: `apps/docs/content/docs/build/routes/rate-limits.mdx`
  and `apps/docs/content/docs/build/cache/read-write.mdx`.
- [Page types](references/page-types.md): the page types, frontmatter and shapes.
- [Components](references/components.md): which component fits which content shape, and the rules
  for collapsed and tabbed content.
- [Pipeline](references/pipeline.md): what is generated and from where, the checks to run, and how
  each coding agent finds this skill.
- [Review checklist](references/review-checklist.md): the definition of done to paste into a pull
  request.
