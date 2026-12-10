# Review checklist

Paste this into the pull request and tick each line, with the evidence beside it. A line that does
not apply says why. A check that could not run says which one and why; never tick it.

```md
## Docs review

- [ ] Every acceptance check listed for the task passes; the output or counts are pasted below.
- [ ] `bun run check` passes in `apps/docs`.
- [ ] `bun run build` passes in `apps/docs`.
- [ ] No generated file was edited by hand; `bun run generate:check` is clean.
- [ ] Every changed URL has a redirect in `apps/docs/redirects.json`, pointing at the final URL, with no chains.
- [ ] Text follows `WRITING.md`; `bun scripts/user-text.ts` passes.
- [ ] Each page has one type and follows its shape: line one says what the page does, code comes next, options sit in a table, the result is shown, Good to know has at most five bullets.
- [ ] Noise checklist passes on every touched page: no "is not X" lines, no edge case before the basic answer, no whole file where a region fits, no prose that repeats the code, no big words.
- [ ] Voice: small words, short lines; code, API names, error codes, commands, paths and numbers are exact.
- [ ] No fact was invented or changed; doubtful facts were checked against the source.
- [ ] Every caveat about data loss, an auth bypass or a leaked secret is still on the page, first in Good to know.
- [ ] Every fact `apps/docs/evals/questions.yaml` and the tests under `apps/docs/tests` assert is still on the page; `bun run test` passes in `apps/docs`.
- [ ] Every cut fact is listed under "Cut facts" below (page, one line).
- [ ] A task that fails without setup has a `Needs:` line linking the setup; no "Before you begin" block.
- [ ] Code comes from `<include>` of tested example files, cut to the lines that matter with a region where the file holds more; no new inline code where an include is possible; a fence that cannot compile alone carries `illustrative="true"`.
- [ ] Changed or dropped headings keep their old anchor with the `[#anchor]` form, on the heading that now holds the content.
- [ ] Pages are placed in their sidebar group through the catalogs (and `sidebar-catalog.ts` for
      groups that list pages by hand), not `meta.ts`.
- [ ] A breaking change before 1.0 has a changelog entry with `Before:` and `After:` code spans.
- [ ] New pages come from `bun run docs:new`, and no `TODO` title, description or template comment is left.
- [ ] A change to `WRITING.md`, `apps/docs/CONTRIBUTING.md`, a template or the pipeline updates the `relkit-docs` skill in the same pull request.
- [ ] A structural change (new page, navigation, `apps/docs/redirects.json`, `apps/docs/scripts`) has a maintainer's approval.

### Evidence

<!-- Paste command output or counts here. -->

### Cut facts

<!-- page: the fact, one line each. "None" when nothing was cut. -->

### Found, not fixed

<!-- Problems noticed outside this task. -->
```
