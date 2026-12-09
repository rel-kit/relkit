---
name: relkit-docs
description: Write and review RelKit user-facing text with the docs pipeline this repository uses. Use for any change to apps/docs (pages, catalogs, redirects, generators), any README.md, WRITING.md, CONTRIBUTING.md, CHANGELOG.md, template READMEs, skill references under .agents/skills and templates/default/v1/*/.agents/skills, CLI help text, CLI and runtime error messages, and the error catalog in packages/relkit/src/diagnostics/codes. Also use to review a diff that touches any of these.
---

# RelKit docs

The docs site in `apps/docs` runs on Blume, a Markdown-first framework on Astro. It is not
Next.js or Fumadocs; ignore guidance written for those.

Read both of these before the first edit, every session. This skill does not repeat them:

- [`WRITING.md`](../../../WRITING.md): product name, voice, banned terms, messages and changelog
  format.
- [`apps/docs/CONTRIBUTING.md`](../../../apps/docs/CONTRIBUTING.md): page sections, includes,
  catalogs, components, public API coverage and verification.

When this skill, `WRITING.md` and `apps/docs/CONTRIBUTING.md` disagree, the two repository files
win. Report the conflict instead of resolving it silently.

## Scope

- Docs pages in `apps/docs/content` (Learn, Concepts, Modules, Guides, blog) and the generators,
  catalogs and redirects under `apps/docs`.
- Repository Markdown a user reads: `README.md`, package and template READMEs, `CHANGELOG.md`,
  `WRITING.md`, `CONTRIBUTING.md`, `apps/docs/CONTRIBUTING.md`.
- Skill text: `.agents/skills/relkit` (the app skill and its only hand-edited copy; `bun
  scripts/sync-app-skill.ts` copies it into every template under
  `templates/default/v1/*/.agents/skills/relkit`), `.agents/skills/relkit-deploy` and this skill.
- CLI help and messages in `packages/cli/src` and `packages/create-relkit/src`, and the error
  catalog in `packages/relkit/src/diagnostics/codes`.

## Workflow

1. Identify the reader and the page type. Pick one type from
   [page types](references/page-types.md); one page serves one reader goal.
2. Copy the page template for that type from `apps/docs/page-templates` and follow its sections
   in order.
3. Find the tested example file that shows the code, or add one, and include it with
   `<include source="...">`. Do not paste code that an include can supply.
4. Place the page through the catalogs in `apps/docs/scripts` (`guide-catalog.ts` and the
   `*-guide-catalog.ts` files), never by editing a `meta.ts` file. Record its installation
   disposition in `apps/docs/scripts/installation-coverage.json`.
5. Add a redirect in `apps/docs/redirects.json` for any changed URL, pointing straight at the final
   URL. Update older entries so that no redirect chains.
6. Run the checks in [pipeline](references/pipeline.md) and record their results.
7. Fill in the [review checklist](references/review-checklist.md) and paste it into the pull
   request.

## Hard rules

- Never edit generated files; change the generator, catalog or source and regenerate.
- No inline code where an include of a tested example file is possible. A fenced `ts` or `tsx`
  block that cannot compile alone (a fragment, a signature, a before and after) carries
  `illustrative="true"` after its language; `bun run check:inline-code` fails on any other fence.
- One name per concept; use the name the rest of the docs already use.
- Every page states its prerequisites and the result the reader should see.
- Before 1.0, a breaking change needs a changelog entry with `Before:` and `After:` code spans.

## References

- [Page types](references/page-types.md): the page types, frontmatter and skeletons.
- [Components](references/components.md): which component fits which content shape, and the rules
  for collapsed and tabbed content.
- [Pipeline](references/pipeline.md): what is generated and from where, the checks to run, and how
  each coding agent finds this skill.
- [Review checklist](references/review-checklist.md): the definition of done to paste into a pull
  request.
