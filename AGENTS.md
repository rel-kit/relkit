# AGENTS.md

This is the working guide for agents in the RelKit repository. User instructions
take precedence; a more-specific `AGENTS.md` in a subtree takes precedence
over this file. Read it before editing.

## Replies

- **Advisory:** Use the `/caveman:caveman` skill for every reply to the user. If
  it is not installed, follow the rules below.
- **Advisory:** Keep replies short and to the point: result first, then only what
  the user must know or decide. Use plain words; skip recaps, background, and
  details nobody asked for. Never drop failures, risks, or unverified work.
- **Advisory:** This covers chat replies only. Write code, documentation, commits,
  and pull requests normally.

## Repository

RelKit is experimental until Core reaches 1.0: interfaces may change, and
current consumers are repository samples. Update affected samples directly
within the task while preserving their data and applied migration history. This
does not authorize data deletion or new legacy upgrade commands or
compatibility layers.

Every feature is Core or Labs. Core is covered by the stability policy; Labs can
change in any release and carries the `@experimental` tag. The
[maturity table](apps/docs/content/docs/maturity.mdx) lists which is which, and
the [versioning and upgrades page](apps/docs/content/docs/versioning.mdx) holds
the stability policy, the 1.0 criteria and the target date: semantic versioning
for Core from 1.0, and from 1.0 a deprecated Core API keeps working with a coded
`RELKIT_DEPRECATED_*` warning for one minor release, and every breaking change
ships with a `relkit migrate` rule. Before 1.0, a breaking change that an
approved change lists needs only a changelog entry that shows the new form
(`Before:` and `After:` code spans; `bun scripts/breaking-migrations.ts`
checks it); repository samples are rewritten by hand in the same change. The
`0.9.0` release kept its
[migration guide](apps/docs/content/guides/migrate/relkit-0-9.mdx).

RelKit is a strict TypeScript monorepo managed by Bun `1.3.10` and Turborepo.
The main product topology is:

| Path                    | Role                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `apps/docs`             | Searchable Blume/Astro Learn, Modules, Guides, and generated API/CLI reference, normally served on port `3001`.                 |
| `apps/inspector`        | Next.js inspector app, normally served on port `3210`.                                                                          |
| `examples/commerce`     | Canonical executable example and cross-feature acceptance application.                                                          |
| `integrations/packages` | Independently publishable Redis, S3, Docker, local, Cloudflare, telemetry, AWS, and Pulumi integrations.                        |
| `packages/`             | Authoring APIs, compiler/graph, engine, runtimes, providers, CLI, generator, and Pulumi deployment.                             |
| `templates/default/v1`  | Generated `minimal`, `api`, and `agent` projects.                                                                               |
| `tools/typescript-api`  | Private `relkit-typescript` package: the TypeScript 5.9 API for tooling while the workspace compiles with TypeScript 7.         |
| `tests/`                | Type, unit, compiler, contract, integration, restart, inspector, generator, deployment, container, security, and browser tests. |
| `scripts/`              | Boundary, build, release, smoke, performance, and verification tooling.                                                         |
| `docs/`                 | User documentation, technical specifications, decisions, and evidence.                                                          |
| `openspec/`             | Change proposals, tasks, delta specifications, and change evidence.                                                             |
| `repos/effect`          | Local Effect reference source, ignored by Git; never edit or install in it.                                                     |

Generated projects run a backend on `PORT=3000`. Inspection defaults to disabled;
`inspector: { enabled: true }` starts only an authenticated bridge on `127.0.0.1:0`.
The separately installed `@relkit/inspector` owns the Next UI (default `3210`) and
DuckDB history. `.relkit/generated` contains graph and manifest outputs;
`.relkit/build` contains server and deployment build output; `.relkit/state` and
`.relkit/observability` contain local runtime data. Preserve user-owned output
and dirty worktree changes.

New applications group generic, database, and auth boundaries at
`src/services/<name>/service.ts`, with their descriptors, schemas, helpers, and
assets colocated beneath that service. Routes remain in `src/routes`; environment
contracts and explicitly imported configuration/provider fragments live in
`src/platform`. Application descriptors use plain TypeScript and public RelKit
APIs, without requiring Effect imports.

Existing flat `src/<name>/service.ts` applications remain supported; add preserves
their detected layout and empty projects default to grouped. Never mix service
roots, nest boundaries, or create an aggregate `src/services/service.ts`.
Cross-service and route imports use the destination's public `service.ts`;
Platform cannot import services or Routes. Helpers do not independently create
domains. Preserve logical IDs, exposure, policies, and durable versions during
source-only moves. Optional `relkit migrate layout` previews before `--write`;
`--rollback <receipt>` restores only matching owned bytes. Check, typecheck, and
fresh `relkit dev --prepare` are required after either operation (advisory).

## Commands

From the repository root:

```sh
bun install --frozen-lockfile
bun run typecheck
bun run check
bun run test:all
bun run build
bun run verify
bun run prepush
bun run prepush:full
```

Use focused scripts such as `bun run test:packages`, `bun run test:compiler`,
`bun run test:integration`, `bun run test:inspector`,
`bun run test:generator`, `bun run test:examples`, `bun run test:docs`, and
`bun run test:deployment` while iterating. Use `bun run test:local-docker` for
the opt-in Redis/MinIO Docker lifecycle.
The repository guardrail suite is `bun test tests/phase0.test.ts`.
`test:all` is fail-fast and local by default. Cloud acceptance requires
explicit `RELKIT_TEST_ALL_CLOUD=1`, `RELKIT_AWS_INTEGRATION_REGION`, and
`RELKIT_AWS_INTEGRATION_IMAGE`; do not incur cloud cost without authorization (advisory).
Before any authorized push, commit, then run `bun scripts/ci-local.ts` and push only when it
passes on that commit (advisory). It runs the pull request workflow
(`.github/workflows/checks.yml`) with [act](https://nektosact.com) in Docker, one job at a
time, on a clone of `HEAD`, without secrets. Install act with `brew install act`.

- `bun scripts/ci-local.ts` runs the jobs every pull request runs, in minutes. GitHub runs
  the rest in parallel, so do not repeat them here without a reason.
- `bun scripts/ci-local.ts --full` runs the jobs this pull request runs: those the changed
  paths need (`scripts/ci-scope-table.ts`). It can take over an hour; `--all` runs every job.
- `bun scripts/ci-local.ts <job>...` runs the named jobs, and `--list` names them. Use it to
  repeat a failed job after a fix.

When Docker or act is unavailable, run `bun run prepush` and say that the local CI run
was skipped. Local runs use arm64 on Apple silicon, so CI stays the authority: report
what differs. Dependency review, the development-loop benchmark, the runtime feature suites, the inspector container, CodeQL, releases, newcomer deploys and scheduled
workflows run only on GitHub; real AWS acceptance is opt-in locally and is not run by CI.
Run `bun run prepush:full` for full local acceptance beyond CI.

Generated-project commands are `bun run dev`, `bun run test`, `bun run check`,
`bun run typecheck`, `bun run build`, and `bun run start`. Cloud and deployment
default to `none`; use `--cloud aws --deploy pulumi` when AWS deployment is
required. Generated projects select the Scalar API reference in development.
`relkit add inspector` enables the bridge and installs `@relkit/inspector` as a
project devDependency; `relkit inspector [--port]` runs that local UI. The application
uses `inspector.connection.host/port` for bridge settings. Neither installing the
tool nor legacy environment flags enables rich inspection in production.

## Editing rules

Rules marked **Enforced** have a check in `bun run prepush` and CI; the
[rules table](CONTRIBUTING.md#rules-and-their-checks) names each check. Rules
marked **Advisory** have no check.

- **Enforced:** Use strict TypeScript, double quotes, semicolons, and the shared
  configs.
- **Enforced:** Keep implementation files at or below 250 lines; split by
  responsibility. Files already over the limit may only shrink.
- **Enforced:** Keep `Bun.*` calls and `bun:` imports in runtime adapters
  (`relkit/runtime/bun`, `relkit/runtime/node`), and `node:` imports too outside the
  CLI, creator, testing and inspector tools; older call sites may only shrink.
- **Enforced:** Do not commit bug-fix reports, raw evidence, or machine-specific
  paths. Link the GitHub issue, keep full reports in CI artifacts, and use
  repository-relative paths.
- **Enforced:** Follow the naming, export, and directory conventions checked by
  `bun run konsistent -- validate`. Before changing them, read
  `.agents/skills/konsistent-config/SKILL.md` (advisory).
- **Advisory:** Prefer existing utilities and standard-library APIs over new
  abstractions or dependencies. Add focused regression coverage for non-trivial
  behavior.
- **Advisory:** Use `apply_patch` for source and documentation edits; do not
  hand-edit generated files.
- **Advisory:** Do not stage, commit, push, reset, check out, or delete
  user-owned work unless explicitly requested. Do not modify protected normative
  documents or `repos/effect` during unrelated work.
- **Advisory:** For scoped OpenSpec/provider compatibility work, the user grants
  standing authority to resolve local blockers autonomously, including changing
  local dependency pins or revising capability evidence when a native guarantee
  is unavailable; ask before cloud spend, destructive actions, or Git operations.
- **Advisory:** Inspect overlapping dirty changes before editing and report
  unavailable or intentionally skipped checks honestly.

## Effect work

- **Advisory:** For all code changes, use the
  [use-effect skill](.agents/skills/use-effect/SKILL.md).
  Read it before discovery or editing, and read and apply its required
  references before each relevant phase.
- **Advisory:** For Effect implementation or review, read
  `.agents/skills/effect/SKILL.md` and the references matching the task before
  editing. Apply it alongside the nearest `AGENTS.md` and established RelKit
  conventions. Use the skill to identify relevant Effect APIs and patterns.
- **Advisory:** For each relevant API or pattern, inspect its implementation,
  tests, and examples in the read-only `repos/effect` checkout, even when the
  skill describes it. Check the pinned Effect version and installed
  `node_modules/effect` source to verify compatibility. If the checkout lacks a
  relevant file, note the gap and use the installed package source.
- **Advisory:** Read `repos/effect/.agents/AGENTS.md` and `repos/effect/LLMS.md`
  if those files exist. Git ignores `repos/*`, so use `rg --no-ignore` when
  searching there; direct file reads continue to work. Do not edit or install in
  `repos/effect`.

<!-- CODEGRAPH_START -->

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.

<!-- CODEGRAPH_END -->
