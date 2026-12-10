# Page style: Code first + Caveman

Every docs page and partial under `apps/docs/content` is written this way. The source of the rules
is the "Shape and voice" section of `apps/docs/CONTRIBUTING.md`; if this file and that section
differ, CONTRIBUTING wins. Error messages, CLI help, READMEs and the changelog keep `WRITING.md`.

## Shape

1. **Line one:** what the page does. One line. No heading before it.
2. **Code:** only the lines that matter, from a tested file. Use a focused snippet:
   `source="<file>#<region>"` with `// #region <region>` markers in the file.
3. **Options in a table.** Never in prose.
4. **The result:** what the reader sees. Status, output or file.
5. **Good to know:** at most five bullets under `## Good to know`. Everything else leaves the page.

When the task fails without setup, line two is `Needs: ...` with a link to the capability's
`#pre-setup` section. No "Before you begin" block. No second setup section.

Each page type has its own shape and word target in the table in CONTRIBUTING and in its template
under `apps/docs/page-templates`. Concept and tutorial pages keep some prose, in the same voice.

## Voice

- Small words. Short lines. Fragments are fine.
- No filler. No "is not X" lines: say what it is, or give the instruction.
- Never repeat in prose what the code shows.
- Exact, never simplified: code, API names, error codes, CLI commands, file paths, numbers.
- `title` keeps its form. `sidebar.label` is a short noun. `description` is one full sentence.

## Noise checklist

Read the draft once per habit. Each hit is a line to cut or rewrite.

1. **Says what a thing is not.** "Transport policy, not authentication." Say what it is.
2. **Edge case in the main path.** Basic answer first; the edge case goes to Good to know or leaves.
3. **Whole file as the example.** Cut it to the lines that matter with a region.
4. **Prose repeats the code.** "`limit: 20` permits twenty requests." Cut it.
5. **Big words.** "Provenance", "deployment-wide quota", "function invocation". Use small ones.

## Never

- Never invent a fact. Never change a fact. Check a doubtful one against the source.
- Never drop a caveat about data loss, an auth bypass or a leaked secret. It stays as a Good to
  know bullet, and it goes first.
- Never drop a fact silently. Log each cut fact under "Cut facts" in your report or pull request:
  page, one line. A reviewer restores it or moves it to reference.
- Never drop a fact that `apps/docs/evals/questions.yaml` or a test under `apps/docs/tests`
  asserts. Keep it on the page, in the new voice. Grep the tests for the page's path first.
- Never edit generated files, `meta.ts`, `apps/docs/content/docs/api`,
  `apps/docs/content/docs/errors` or `apps/docs/content/_snippets`.
- Never drop an anchor other pages link to. Move it: `## Good to know [#limits]`.

## Before and after

Before, 600 words of prose on the page. The opening:

```md
Set a route's `rateLimit` to bound requests for a particular key during a time window. Matching
HTTP middleware runs first; the route limiter then runs before input mapping and function
invocation. Rate limiting is transport policy, not authentication or a guarantee that a business
operation executes once.

[A 33-line route file]

`limit: 20` permits twenty requests per `windowMs: 60_000` for each `x-customer-email` value. Both
values must be positive safe integers. `store` refers to the cache above by its ID, without
importing the domain's private cache file into the route.
```

After, about 100 words of prose. The full page is
`apps/docs/content/docs/build/routes/rate-limits.mdx`:

```md
Cap requests per key on one route.

<include source="examples/commerce/src/routes/orders/route.ts#rate-limit" lang="ts" meta='title="src/routes/orders/route.ts"'>
  /_snippets/source/examples/commerce/src/routes/orders/route--rate-limit.ts
</include>

| Option     | Does                                                     |
| ---------- | -------------------------------------------------------- |
| `limit`    | Requests per window.                                     |
| `windowMs` | Window in milliseconds.                                  |
| `key`      | Who is counted. Header, query, path, cookie or constant. |
| `store`    | Cache for counters. Must have in production.             |

Over limit: `429`, `code: "rate-limited"`, `Retry-After` header.

## Good to know

- Key not hashed. Keep secrets out of it.
- No `store` = memory counters. Dev only.
- Caller can fake a header. Check it in middleware.
```

The second gold example, with several steps, is
`apps/docs/content/docs/build/cache/read-write.mdx`.

## Self-review before you finish

- Line one says what the page does, in one line.
- The first code block is on the first screen.
- No paragraph longer than three short lines, except on concept and tutorial pages.
- Every option is in a table. No prose repeats the code.
- Good to know has at most five bullets; a security or data-loss caveat is first.
- Every fact the tests and the question set assert is still on the page.
- Each cut fact is logged.
