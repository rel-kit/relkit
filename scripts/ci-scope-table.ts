/**
 * Which CI jobs a change below a path needs besides the jobs every pull request runs. A path in no row
 * needs every job, so add a row only when nothing a left-out job runs reads the path.
 */

/** Job groups a pull request can leave out. */
export const CI_GROUPS = [
  "docs",
  "packaging",
  "postgres",
  "mysql",
  "mongodb",
  "container",
] as const;
export type CiGroup = (typeof CI_GROUPS)[number];

/**
 * First match wins. Reasons that are not obvious from the path:
 * - README, changelogs, evidence and the docs site go into the packed release (release-check.ts,
 *   positioning.ts, release-evidence.ts).
 * - The generated API pages link to the first test that uses a symbol (public-api-examples.ts), so a
 *   test change can make them stale.
 * - The listed integrations are not a dependency of a template, the CLI or RelKit. `langchain` is,
 *   so it has no row.
 * - `@relkit/mysql` and `@relkit/mongodb` are no dependency of a template, the CLI or RelKit either;
 *   each one's own job runs its tests on its database, and its Core suite is selected by the paths it
 *   runs (core-selection.ts).
 * - The database capability suites (`*-capabilities` in runtime-features.sh) and the replica job of
 *   core-runtimes.yml have no group here: a change selects them through the paths of their rows in
 *   the coverage table (core-selection.ts), which also sets `core`, so a change outside those paths
 *   runs neither.
 */
export const CI_GROUPS_BY_PATH: readonly (readonly [RegExp, readonly CiGroup[]])[] = [
  [/^(README|CHANGELOG|RELEASE_NOTES|RELEASE_CHECKLIST)\.md$/u, ["packaging"]],
  [/^(AGENTS|CODE_OF_CONDUCT|CONTRIBUTING|SECURITY|WRITING)\.md$/u, []],
  [/^docs\/evidence\//u, ["packaging"]],
  [/^(docs|openspec|plans|\.agents|\.claude|\.codex|\.cursor|\.vscode)\//u, []],
  [/^\.changeset\/[^/]+\.md$/u, ["packaging"]],
  [
    /^\.github\/(ISSUE_TEMPLATE\/|CODEOWNERS$|OPEN_SOURCE_LAUNCH\.md$|pull_request_template\.md$)/u,
    [],
  ],
  [/^\.github\/(codeql\/|dependabot\.yml$|actionlint\.yaml$)/u, []],
  [/^\.github\/workflows\/(codeql|metrics|performance|upstream-agents|walkthrough)\.yml$/u, []],
  [/^apps\/docs\//u, ["docs", "packaging"]],
  [/^tests\/(compiler|contracts|security|types|unit)\//u, ["docs"]],
  [/^integrations\/packages\/(ai-sdk|inngest|otlp|s3|sentry|trigger)\//u, ["docs", "packaging"]],
  [/^integrations\/packages\/mysql\//u, ["mysql", "docs", "packaging"]],
  [/^integrations\/packages\/mongodb\//u, ["mongodb", "docs", "packaging"]],
];

/**
 * Paths that need every other job but cannot change what the development-loop benchmark measures: it
 * runs scripts/dev-loop-benchmark on the built packages. The benchmark takes as long as all other jobs.
 */
export const NOT_MEASURED_PATHS: readonly RegExp[] = [
  /^scripts\/(auto-changeset|certify|ci-local|ci-scope|contributor-quickstart|core-selection|creation-canary|fresh-clone|launch\/|maturity|node-creation|openspec-progress|pr-automation|publish-release|rehearse|release-|runtime-|select-release|upstream|walkthrough|workflow-lint)/u,
  /^\.github\/workflows\/(?!checks\.yml$|release-readiness\.yml$)/u,
  /^(apps\/inspector|tests)\//u,
];

/**
 * Paths that hold no code: a pull request that changes only these runs the static checks and the unit
 * tests (several read the root guides), and leaves out the type-checks and the other focused tests.
 */
export const DOCUMENT_PATHS: readonly RegExp[] = [
  /^[^/]+\.md$/u,
  /^(docs|openspec|plans)\//u,
  /^\.changeset\/[^/]+\.md$/u,
  /^\.github\/(ISSUE_TEMPLATE\/|CODEOWNERS$|OPEN_SOURCE_LAUNCH\.md$|pull_request_template\.md$)/u,
];

/** Files the workflow checks read. */
export const WORKFLOW_PATHS =
  /^(\.github\/(workflows\/|actions\/|actionlint\.yaml$)|scripts\/workflow-lint\.ts$)/u;

/** Paths that can change what a created project is; they add the creation jobs to the run. The
 * tasks template depends on `@relkit/postgres`, and the agent and fullstack templates on
 * `@relkit/redis`. */
export const CREATION_PATHS =
  /^(packages\/create-relkit\/|packages\/cli\/|integrations\/packages\/(postgres|redis)\/|templates\/|scripts\/creation-canary\.ts$|scripts\/fresh-clone-typecheck\.ts$|\.github\/workflows\/(creation-canary|checks))/u;

/** Paths the contributor quickstart runs or reads; they add it to the run. */
export const QUICKSTART_PATHS =
  /^(CONTRIBUTING\.md|package\.json|bun\.lock|turbo\.json|scripts\/(build|contributor-quickstart)\.ts|\.github\/workflows\/checks\.yml)$/u;
