# Writing standard

This standard covers every word a RelKit user reads: the README, the docs site, package READMEs,
template READMEs, CLI help and output, error messages, the error-code catalog and the changelog.
`bun scripts/user-text.ts` checks the parts that can be checked; reviewers check the rest.

## Product name

- Write **RelKit** in prose, headings, help text and messages.
- Never write `RELKIT` or `Relkit` outside code. The check fails on both.
- Package names, commands, environment variables and error codes keep their own spelling:
  `relkit`, `create-relkit`, `RELKIT_ENV`, `RELKIT_SCHEMA_UNAVAILABLE`.
- The `Relkit` type namespace that applications augment (`declare global { namespace Relkit { … } }`)
  is code and keeps its name.

## Voice

Docs pages and partials under `apps/docs/content` follow the page shape and voice in
[`apps/docs/CONTRIBUTING.md`](apps/docs/CONTRIBUTING.md#shape-and-voice): code first, small words,
short lines. That section wins there. The rules below cover the README, package and template
READMEs, CLI help and output, error messages, the error-code catalog and the changelog.

- Write for an application developer who has not read RelKit's source.
- Use short sentences, the active voice and the present tense. Say "you".
- Lead with what the reader can do, then the details.
- Use sentence case for headings, titles, buttons and labels.
- Name the file or terminal before asking the reader to change or run something, and say what
  they should see afterwards.
- Do not write "simply", "just", "easy" or "obviously". Do not use exclamation marks.
- Put commands, flags, file names, identifiers and values in backticks.

## Banned terms

These words describe how RelKit is built and released, not how to use it. Do not use them in
user-facing prose. The check fails on them in the README, docs pages that are not generated,
package and template READMEs, CLI help, CLI failure messages and the error-code catalog.

| Do not write       | Write instead                                                         |
| ------------------ | --------------------------------------------------------------------- |
| tuple              | combination (of options)                                              |
| certified          | tested, supported                                                     |
| readiness evidence | test results                                                          |
| receipt            | confirmation, record, acceptance record, migration record             |
| capsule            | snapshot, copy                                                        |
| cohort             | set of packages, tested package versions, versions that work together |
| admission          | acceptance, access check                                              |

An identifier that contains one of these words, such as `AcceptRunReceipt`, is fine in backticks.
Generated API reference pages describe identifiers and are not checked for banned terms.

Instructions meant for coding agents belong in `AGENTS.md` and the skills under `.agents/skills`,
not in the README or the docs. Docs output that agents read, such as `llms.txt`, may carry two
things and nothing more: directions to the right page, and facts about what is deprecated or
removed and what replaces it.

## Messages

Every error or warning the CLI or runtime shows is one record, a `Failure` from
`relkit/diagnostics/failure`. The printer lays it out. Never write `next:` or `docs:` lines, a code in
front of a message, or a `console.error` by hand; `bun scripts/error-presentation.ts` fails on them.

| Part                | Write                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `code`              | A stable `RELKIT_*` code.                                                                                    |
| `message`           | What happened, in one sentence, with the user's own names. No code and no next step.                         |
| `where`             | The file, line and column, relative to the project.                                                          |
| `found`, `expected` | The two values, when a rule compares them. A value the message already has prints once.                      |
| `fix`               | The next step here: a command, a file to change or an option to pass. Without it, the catalog's step prints. |
| `causes`            | The error that was caught, through `causeOf`. Never drop it and never copy its words.                        |
| `outcome`           | What the command left behind, such as "Nothing was changed."                                                 |

A terminal shows the parts with labels, wrapped at its width:

```txt
▲  Domain descriptor ID "orders.pay" must start with "billing.".

  Cause    RELKIT_ID_INVALID
  Where    src/services/billing/functions/pay.function.ts:4:20
  Fix      Use letters and numbers joined by dots, hyphens or underscores. Inside a domain, start
           IDs with the domain name and give the service the same ID as the domain.
  Docs     https://relkit.dev/docs/errors/relkit-id-invalid
```

Redirected output has one form that scripts already read, and `--json` prints the record:

```txt
RELKIT_SCHEMA_UNAVAILABLE: input of orders.create cannot produce a JSON Schema.
  next: Use a schema library that can describe itself as JSON Schema, such as Zod 4.
  docs: https://relkit.dev/docs/errors/relkit-schema-unavailable
```

- Name what the user typed or wrote: `the service "billing"`, not "the operation".
- Say what is true. A file that cannot be read is not missing, and a server that was never reached did
  not refuse.
- Say "a bug in RelKit" only for a file RelKit generated or an error nothing expected.
- Never print a value that validation refused, a header, or a whole URL with its password.
- Leave out the next step when the message already gives it.

Each code has an entry in the catalog under `packages/relkit/src/diagnostics/codes/`. The entry holds the
code's title, what happened, the next step and, rarely, a hand-written docs page. The docs site
generates one page per code from the catalog, and docs generation fails when a code the source can
emit has no entry. To add a code:

1. Raise it with `failWith` in the CLI, or a `CodedError` elsewhere, with a message that names the thing that failed.
2. Add its entry to the catalog file for the package that emits it.
3. Run `bun run --cwd apps/docs generate` to create its page.

Keep codes stable: a code is part of the public interface. A failure that moves
from one published code or exit status to another is a Breaking change, with a section of an upgrade
guide. One that moves from `RELKIT_INTERNAL_ERROR` or no code to its own is Fixed. The words of a
message may change in any release.

## Changelog

`CHANGELOG.md` has one section per release, newest first, headed by the release version. Each
section groups changes under **Breaking**, **New** and **Fixed**, in that order, and leaves out
empty groups. Each change is one line that says what changed for the user:

```md
## 0.9.0

### Breaking

- `relkit/schema` exports the built-in builder as `s` instead of `z`. [Migration](https://relkit.dev/guides/upgrade/relkit-0-9#schema-builder)

### New

- Functions accept Valibot and Effect Schema contracts.

### Fixed

- `relkit dev` keeps serving the last good build when a save fails to compile.
```

From 1.0, every Breaking line links to its section of the migration guide; versioning fails on a
Breaking change without one. Before 1.0, a Breaking line shows the old and the new form instead, as
`Before:` and `After:` each followed by a code span, for example
``Before: `realtime: redisRealtime()` After: `cache: { default: redis() }` ``. Changeset summaries become these lines, so write each changeset summary as one
finished changelog line. Start the summary with `Breaking:`, `New:` or `Fixed:` to choose its group.
Without a prefix, a major bump is Breaking, a minor bump is New and a patch is Fixed. The release
notes repeat the release's section under **Changes**.
