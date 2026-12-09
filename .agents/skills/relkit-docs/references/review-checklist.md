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
- [ ] The task's Status cell in its phase table in the docs revamp plan is updated.
- [ ] Text follows `WRITING.md`; `bun scripts/user-text.ts` passes.
- [ ] Each page has one type and follows its skeleton; prerequisites and the expected result are stated.
- [ ] Code comes from `<include>` of tested example files; no new inline code where an include is possible; a fence that cannot compile alone carries `illustrative="true"`.
- [ ] Changed headings keep their old anchor with the `[#anchor]` form.
- [ ] Pages are placed through the catalogs, not `meta.ts`.
- [ ] A breaking change before 1.0 has a changelog entry with `Before:` and `After:` code spans.
- [ ] New pages come from `bun run docs:new`, and no `TODO` title, description or template comment is left.
- [ ] A change to `WRITING.md`, `apps/docs/CONTRIBUTING.md`, a template or the pipeline updates the `relkit-docs` skill in the same pull request.
- [ ] A structural change (new page, navigation, `apps/docs/redirects.json`, `apps/docs/scripts`) has a maintainer's approval.

### Evidence

<!-- Paste command output or counts here. -->

### Found, not fixed

<!-- Problems noticed outside this task. -->
```
