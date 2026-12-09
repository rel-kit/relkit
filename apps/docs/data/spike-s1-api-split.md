# Spike S1: can API output be split per symbol

Task P3-00 of the docs revamp. This is a written finding. It changes no committed output.

## Result

Per symbol works, without a change to the docgen patch. Emit one page per public symbol, an index page per subpath, and list only the subpath index pages in the sidebar. Three conditions must hold, and each one needs generator work in P3-01 and P3-02:

1. Emit public symbols only. Native docgen output holds 5,543 distinct entry names against 2,576 public declarations. Splitting all of it makes about 7,000 pages and about 6 GB of build memory.
2. Keep class members (`property`, `method`, `static method` entries) on their parent's page, and emit one page when a re-export repeats a name.
3. Do not render a symbol sidebar for every page. A sidebar that lists every symbol makes each HTML page 920 KB.

## Where the page boundary is decided

| Step              | File                                                             | What it decides                                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native docgen run | `apps/docs/scripts/docgen-process.ts` (`nativeDocgen`)           | One `{ sourcePath, markdown }` per source file. Docgen already writes one module page per file, so the data is finer than a subpath.                                                                                 |
| Composition       | `apps/docs/scripts/generate-api.ts` (`renderApi`, `cleanDocgen`) | The boundary. `renderApi` joins every module of a subpath into one string and returns one page. `cleanDocgen` turns a file heading into `##` and each entry into `###`.                                              |
| Re-exports        | `apps/docs/scripts/api-reexports.ts`                             | Copies an entry under each alias, which is why the same name appears more than once.                                                                                                                                 |
| Curation          | `apps/docs/scripts/api-curation.ts` (`leadWithCommonApis`)       | Moves the most-used `###` entries to the top of the page. It works on `###` boundaries, so it already treats an entry as a unit.                                                                                     |
| Symbol table      | `apps/docs/scripts/public-api-pages.ts` (`publicExports`)        | The "All exported APIs" table, one row per public name and import path, linking to the old `#anchor`. It throws `Undocumented public API` when a public symbol has no contract, so export coverage survives a split. |
| File name         | `apps/docs/scripts/generate.ts`                                  | One `docs/api/<slug>.mdx` per entry of `apiPackageDefinitions`.                                                                                                                                                      |

The patch in `patches/@effect%2Fdocgen@4.0.1.patch` only widens the source glob to `.ts`, `.tsx`, `.mts` and `.cts` and sorts the file list. Docgen's own output needs no change. A split is post-processing of the `###` entries that `cleanDocgen` already produces.

## Prototype

The prototype splits the generated `docs/api` pages on `###` entries outside code fences, keeps member entries with the preceding entry, and writes an index plus one page per entry. It ran on `relkit/cache` first, then on the whole reference.

`relkit/cache`:

| Variant                         | Pages                        |
| ------------------------------- | ---------------------------- |
| Today                           | 1                            |
| One page per entry, all entries | 1 index and 105 symbol pages |
| One page per public symbol      | 1 index and 50 symbol pages  |
| Grouped by kind                 | 1 index and 5 kind pages     |

The 50 public symbols equal the 50 rows of the cache export table. The other 55 entries are internals (20) and repeated names (35, from re-exports).

The whole reference, 36 subpath pages, 7,893 `###` entries:

| Count                                           | Value                                                                                                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Distinct entry names                            | 5,543                                                                                                                                                          |
| Public declarations (`api/public`)              | 2,576                                                                                                                                                          |
| Rows in the export tables (name by import path) | 2,871                                                                                                                                                          |
| Entries by kind                                 | 5,002 plain (functions and constants), 1,117 interface, 806 type alias, 429 namespace export, 327 class, 133 property, 76 method, 1 static method, 2 namespace |

## Measurements

One run each, on a 10-core Mac, one build at a time, with `blume build --no-strict`. The numbers below show the scale, not an exact figure: a repeat run differed by about 30 percent in time. Each build was a scratch site outside the repository that holds only the reference pages, the shared snippets and a one-page home. A scratch site needs its own copy of `node_modules`, because Blume mirrors dependencies that sit outside the project root.

| Variant                                                                | Pages built | Time  | Peak memory (max RSS) | Output size | Output files |
| ---------------------------------------------------------------------- | ----------- | ----- | --------------------- | ----------- | ------------ |
| Today's 41 reference pages, default sidebar                            | 42          | 38 s  | 2.4 GB                | 52 MB       | not counted  |
| Grouped by kind (213 reference pages), default sidebar                 | 215         | 25 s  | 3.3 GB                | 77 MB       | not counted  |
| Per entry, all public names, repeats kept, default sidebar             | 4,339       | 122 s | 4.3 GB                | 6.2 GB      | not counted  |
| Per public symbol, repeats removed, default sidebar                    | 2,626       | 59 s  | 3.0 GB                | 2.3 GB      | 10,568       |
| Per public symbol, repeats removed, sidebar lists subpath indexes only | 2,626       | 29 s  | 3.3 GB                | 179 MB      | 10,568       |

Reading the table:

- The default sidebar inlines the navigation tree in every HTML page. With 2,624 symbol pages that is 920 KB per page, which is why the third and fourth rows are large. With the index-only sidebar a symbol page is 56 KB. The navigation generator already lists pages explicitly, so P3-01 step 5 gives this result.
- Time and memory grow with the page count more than with the amount of text: the per-symbol variant holds 2.1 MB of Markdown against 3.9 MB for today's pages, and builds slower than the 5-page-per-subpath variant.
- The largest symbol page in the prototype is about 11 KB. The largest index page is about 36 KB (jobs), under the 50,000 character limit P3-01 sets. Today `docs/api/jobs.mdx` is 446 KB.
- Every symbol page adds an HTML, a JSON, a Markdown and an MDX file. The prototype adds 10,568 files. `apps/docs/dist` has 4,307 files today, so a full split gives about 14,900. The file-count limit of the Cloudflare static assets deployment was not checked. Confirm it before P3-01 merges.
- Extrapolation: if all 5,543 distinct names became pages (about 7,000 with repeats), build time is about 200 s and peak memory about 5 to 6.5 GB, from the slope of the 2,626 and 4,339 page builds. The dev script sets an 8 GB heap, so that is close to the limit. Public symbols only leave a margin of more than 4 GB.
- The dev server was not measured with the split reference. The dev script serves every page, so P3-01 should measure `bun run dev` memory on the split output.

## Outcome

The first of the plan's three outcomes: per symbol works.

- Grouping by kind is not needed. It gives 5 pages for cache, which is too coarse to be named after what a page documents and leaves the large kinds (functions, interfaces) as long pages again. Keep it as the fallback if the file-count limit blocks a full split.
- The docgen patch does not need to change.

## What P3-01 and P3-02 must handle

- Restrict output to public symbols. P3-02 already lists this as "reachable from the package's public export map". The export tables are the source of truth: `publicExports` already resolves every public name to a contract. Do the restriction in P3-01 or before it, or the split builds 5,543 pages.
- Attach `(property)`, `(method)` and `(static method)` entries to their parent. Without that rule 210 entries become pages named `code` or `name`.
- Remove repeated names. Re-exports and legacy exports write the same entry up to three times, for example 35 of the 105 cache entries. The index table keeps one row per name and import path.
- Names that differ only by case or punctuation share a slug; the prototype found none after repeats were removed.
- Keep each old `###` heading on the index page, so deep links such as `/docs/api/jobs#definejob` still land. The prototype did not do this.
- Sidebar: list the subpath index pages, and add a subpath's symbol pages when it is open. The duplicate label check of Blume (`BLUME_NAV_DUPLICATE_LABEL`) fired in the run that kept repeated names ("AgentAdapterError" three times under one subpath); removing repeats and listing symbol pages under their subpath avoids it.
- The prototype did not resolve cross-links between entries (docgen emits links such as `#definecache`). P3-01 must rewrite them to the symbol page, and `blume validate --strict` will check them.
- Check the Cloudflare file-count limit and `bun run dev` memory before the split lands.

## Method

The prototype is a Python script that reads `apps/docs/content/docs/api` and `apps/docs/content/_snippets/generated/exports`, written outside the repository and not committed. Counts come from the generated pages at the commit this report is committed with.
