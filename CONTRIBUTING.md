# Contributing to RelKit

## Quickstart

Needs Bun 1.4.5 and Node.js 24.

```sh
git clone https://github.com/rel-kit/relkit && cd relkit
bun install --frozen-lockfile
bun run build
bun run test:unit   # fast loop
bun run prepush     # what CI runs; use it before opening a pull request
```

## Before you start

Thank you for improving RelKit. Please open an issue before substantial design work so maintainers
can confirm scope and avoid duplicate effort. Use the focused scripts listed in `AGENTS.md` while
iterating.

## When a change needs an OpenSpec change

Open an OpenSpec change under `openspec/changes/` and link it from the pull request when the change:

- adds a public API or a descriptor kind;
- breaks existing behavior;
- adds a provider family;
- changes the application graph or a protocol format; or
- is security-sensitive.

Other changes — bug fixes, hardening, documentation, tests and internal refactors — do not need one.
Architecture decisions that should outlast a change still go in an ADR under `docs/adr`.

## Writing

Every word users read — the README, docs, CLI help, error messages and the changelog — follows the
[writing standard](WRITING.md). Run `bun scripts/user-text.ts` to check spelling and banned terms.

## Core and Labs

Every package declares a tier in the `relkit.maturity` field of its `package.json`. Core features
are covered by the stability promise; Labs features can change in any release, carry the
`@experimental` TSDoc tag on every export, and set `labs: true` on their docs pages. The
[maturity table](https://relkit.dev/docs/maturity) lists every feature; its source is
`scripts/maturity.ts`. Run `bun scripts/maturity.ts` after changing a tier, an export of a Labs
package or a Labs docs page.

The [versioning and upgrades page](https://relkit.dev/docs/versioning) holds the stability policy,
the 1.0 criteria and the 1.0 release date. In 1.x, a breaking change of Core may ship in a minor
release, never in a patch; from 2.0, it waits for a major. A deprecated Core API keeps working for at
least one minor release with a `RELKIT_DEPRECATED_*` warning that names its replacement (use
`deprecated()` from `relkit/diagnostics`), and the forms deprecated by 1.3 keep working for all of
1.x. From 1.0, every breaking change is marked Breaking in the changelog and links its section of an
upgrade guide. When application code has to change, a `relkit migrate` rule rewrites it; when there
is no code to rewrite, such as a newer runtime version, the guide section is enough. Before 1.0, a
breaking change that an approved change listed shipped with a changelog entry that showed the old
and the new form, and no rule or guide.

## Stop-doing rules

Review rejects a change that:

- adds a new feature area — a descriptor kind, a provider family or an integration — that no
  approved OpenSpec change lists; open the OpenSpec change first and link it from the pull request;
- adds a new feature area whose OpenSpec change names no application outside this repository that
  asked for it or will use it, with what that application needs; samples, templates and examples in
  this repository do not count. A link to an issue or discussion opened by the application's
  maintainer, or the application's name and a contact, is enough; for a private application, its
  maintainer names it in the change, vouches for it and sends the contact to a RelKit maintainer
  privately. The change waits until it names one. Bug fixes, work inside an existing feature area and
  work that keeps a stability promise need no name;
- refuses to create a project on an untested setup; warn instead, and keep refusal behind `--strict`;
- commits raw evidence or bug-fix report files; attach full reports to CI runs and releases, keep a
  short summary under `docs/evidence`, and link the GitHub issue; or
- adds a fast path that only one example application uses; make the general path fast instead.

Bug fixes and hardening remain welcome in both Core and Labs. The pull request template repeats these
rules as the review checklist.

## Development

RelKit is at 1.0: Core is covered by the stability policy, and current consumers include the
repository samples. Update affected samples directly within a scoped change; preserve data and
applied migration history. A breaking change of Core ships in a minor or major release with its
upgrade guide section, and with a `relkit migrate` rule when application code has to change.
Repository samples are rewritten in the same change. Do not add legacy upgrade commands or
compatibility layers merely to retain a sample's old layout.

Pre-release and patched dependencies are listed with an owner and an exit plan in the
[dependency policy](docs/dependencies.md).

## What CI runs

A pull request runs a fast lane in about five minutes: the static checks, the type-checks and the
focused tests, plus the workflow checks or a database job when it changes their paths. A change to
root Markdown files, `docs/` or `openspec/` alone leaves out the workspace type-check and the
focused tests. Add the `ci:full` label to run every job your paths can affect. `main` runs every
job after the merge but the development-loop benchmark and the contributor quickstart, which run
nightly.
`scripts/ci-scope-table.ts` maps paths to jobs, and the `ci:full` run follows it; a path in no row
selects every job. Add a row only when nothing a left-out job runs reads the path, and a job only
with its condition on the scope.
`bun scripts/ci-local.ts` runs the jobs every pull request runs on your machine, and `--full` the same
selection as CI.

## Rules and their checks

Every mandatory rule in this file and in `AGENTS.md` is enforced by a check that `bun run prepush`
and CI run. Rules without a check are advisory and say so.

| Rule                                                                                                               | Enforced by                                                 |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Strict TypeScript with the shared configs                                                                          | `bun x tsc -b` and package `typecheck` (prepush, CI)        |
| Double quotes, semicolons and Prettier formatting                                                                  | `bun x prettier --check` and `bun run lint` (prepush, CI)   |
| Implementation files have at most 250 lines; older oversized files may only shrink                                 | `bun scripts/file-size.ts` in `bun run check` (prepush, CI) |
| Package boundaries and import directions                                                                           | `bun scripts/check-boundaries.ts` in `bun run check`        |
| Naming, export and directory conventions                                                                           | `bun run konsistent -- validate` (prepush, CI)              |
| User-facing text follows the writing standard                                                                      | `bun scripts/user-text.ts` in `bun run lint`                |
| Docs prose uses the vocabulary's preferred terms (`apps/docs/data/vocabulary.json`)                                | `bun scripts/user-text.ts` in `bun run lint`                |
| Authored docs pages have 50 lines or more, unless index pages or listed exceptions                                 | `bun run check:inventory` in `apps/docs` `bun run check`    |
| Authored docs pages show TypeScript through includes of tested examples, or mark the fence `illustrative="true"`   | `bun run check:inline-code` in `apps/docs` `bun run check`  |
| Package tiers, `@experimental` tags and Labs docs flags agree                                                      | `bun scripts/maturity.ts` in `bun run check`                |
| No committed bug-fix reports, raw evidence or machine-specific paths; `docs/` < 5 MB                               | `bun scripts/repository-hygiene.ts` in `bun run check`      |
| Workflows pass the pinned actionlint and zizmor                                                                    | `bun scripts/workflow-lint.ts` (**Workflow checks** job)    |
| Agent skills apply to packages, tools or paths this repository uses                                                | `bun scripts/agent-skills.ts` in `bun run check`            |
| Template copies of the app skill equal `.agents/skills/relkit`, the one hand-edited copy                           | `bun scripts/sync-app-skill.ts` in `bun run check`          |
| Pre-release and patched dependencies are listed with an owner and an exit plan                                     | `bun scripts/dependency-policy.ts` in `bun run check`       |
| `Bun.*` and `node:` code stays in runtime adapters; older call sites may only shrink                               | `bun scripts/portability.ts` in `bun run check`             |
| Errors and warnings go through the printer, have a code and keep their cause; other sites are listed with a reason | `bun scripts/error-presentation.ts` in `bun run check`      |
| Status sentences in docs pages, READMEs and skills match the released version                                      | `bun scripts/version-status.ts` in `bun run check`          |
| Publishable changes carry a Changeset                                                                              | **Changeset coverage** job (CI)                             |
| Pull requests pass `CI Gate` before merge                                                                          | Branch protection on `main`                                 |
| This quickstart works from a clean checkout                                                                        | **Contributor quickstart** job (CI)                         |
| OpenSpec scope and the stop-doing rules                                                                            | Review, using the pull request template checklist           |
| A new feature area names an application outside this repository that asked for it; no check reads the name         | Advisory                                                    |
| Add focused regression coverage for non-trivial behavior                                                           | Advisory                                                    |
| Prefer existing utilities over new abstractions or dependencies                                                    | Advisory                                                    |
| Do not hand-edit generated files                                                                                   | Advisory                                                    |
| Coding agents follow the Effect, `use-effect` and `konsistent-config` skills                                       | Advisory                                                    |
| No cloud spend, destructive actions or Git operations without authorization                                        | Advisory                                                    |

When a change adds a mandatory rule, it adds the check in the same pull request or labels the rule
advisory here.

## Pick a first issue

1. Filter the open issues by the
   [`good first issue`](https://github.com/rel-kit/relkit/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
   label.
2. Comment on the issue before you start, so two people do not do the same work.
3. A maintainer answers within a few days.

## Pull requests

Keep changes focused, add the smallest regression check that proves non-trivial behavior, and update
public documentation when the contract changes. Pull requests must pass `CI Gate`; maintainers
squash-merge approved work. Versioning, release certification and publishing are described in the
[maintainer release guide](docs/maintainers/releasing.md).

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
