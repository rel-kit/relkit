/**
 * Selects the Core features a change touches and the suites that test them. A change to a shared path
 * (the engine, the compiler, a runtime adapter, the suites themselves) selects every feature. The
 * selection is printed as workflow outputs.
 *
 *   git diff --name-only "$BASE" "$HEAD" | bun scripts/core-selection.ts
 *   bun scripts/core-selection.ts --all
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHARED_PATHS } from "./maturity-coverage-paths.js";
import { CORE_COVERAGE, LABS_COVERAGE } from "./maturity-coverage-table.js";
import { TIER_1, type FeatureCoverage } from "./maturity-coverage.types.js";
import { runsFile, suiteLines, suiteNames } from "./maturity-workflows.js";

/** Suites outside the Core table that a change below their path runs. */
const OTHER_SUITES: readonly (readonly [string, string])[] = [
  ["integrations/packages/sentry/", "sentry-conformance"],
  ["packages/relkit/src/emails/", "emails"],
  ["packages/relkit/tests/emails/", "emails"],
  ["packages/relkit/src/engine/email-", "emails"],
  ["packages/relkit/src/notifications/", "notifications"],
  ["packages/relkit/tests/notifications/", "notifications"],
  ["packages/relkit/src/engine/notification-", "notifications"],
  ["packages/relkit/src/engine/notifications-", "notifications"],
  ["packages/relkit/src/inspector-api/notification-", "notifications"],
  ["packages/testing/src/application-notifications", "notifications"],
  ["packages/testing/src/push-", "notifications"],
  ["packages/testing/tests/push/", "notifications"],
  ["packages/client/src/react/notification", "notifications"],
  ["packages/client/src/react/push", "notifications"],
  ["packages/client/tests/react/", "notifications"],
  ["integrations/packages/fcm/", "notifications"],
  ["integrations/packages/onesignal/", "notifications"],
  // `relkit add notification`, its help, and the rename and the codemods of a notification.
  ["packages/cli/src/scaffolding/", "notifications"],
  ["packages/cli/src/cli-help", "notifications"],
  ["packages/cli/src/rename/", "notifications"],
  ["packages/cli/src/migration/code-rules/", "notifications"],
  ["packages/cli/tests/help-examples.test.ts", "notifications"],
  ["packages/cli/tests/push-providers-table.test.ts", "notifications"],
  ["packages/cli/tests/rename/", "notifications"],
  ["packages/cli/tests/migration/codemods/", "notifications"],
  ["packages/create-relkit/src/", "notifications"],
  ["packages/relkit/tests/inspector-api/compatibility/actions-notifications", "notifications"],
  ["tests/generator/add-notification-", "notifications"],
  // The entries of a push, the outbox lines of `relkit check`, and the store of durable work.
  ["packages/cli/src/commands/outbox-note", "notifications"],
  ["packages/cli/tests/check-push-outbox", "notifications"],
  ["packages/cli/tests/check-email-outbox", "notifications"],
  ["packages/cli/tests/check-provider-categories", "notifications"],
  ["tests/compiler/notification", "notifications"],
  ["tests/compiler/push-selection", "notifications"],
  ["tests/compiler/store-required", "notifications"],
  ["tests/integration/notifications-", "notifications"],
  ["tests/integration/store-environment", "notifications"],
  ["packages/relkit/src/pdfs/", "pdfs"],
  ["packages/relkit/tests/pdfs/", "pdfs"],
  ["packages/relkit/src/engine/pdf-", "pdfs"],
  ["packages/relkit/assets/", "pdfs"],
  ["packages/testing/src/application-emails", "emails"],
  ["packages/testing/src/emails-", "emails"],
  ["packages/testing/tests/emails/", "emails"],
  ["integrations/packages/resend/", "emails"],
  ["integrations/packages/usesend/", "emails"],
  ["integrations/packages/ses/", "emails"],
];
const CORE_APP_TESTS = /^tests\/core-app\/tests\/([\w-]+)\.test\.ts$/u;

/** What one run tests. */
export interface CoreSelection {
  readonly features: readonly string[];
  readonly suites: readonly string[];
  /** Feature tests of the Core application; empty for all of them. */
  readonly coreTests: readonly string[];
}

/** The rows a change can select: the Core rows and the Labs rows moving to Core. */
const ROWS: Readonly<Record<string, FeatureCoverage>> = { ...CORE_COVERAGE, ...LABS_COVERAGE };

/** @returns Whether a path is below one of the prefixes. */
const below = (path: string, prefixes: readonly string[]): boolean =>
  prefixes.some((prefix) => path.startsWith(prefix));

/**
 * Tells whether a change to a path has to be covered by the Core tests.
 * @param path - Changed repository path.
 */
export function isCorePath(path: string): boolean {
  return (
    below(path, SHARED_PATHS) ||
    Object.values(ROWS).some((feature) => below(path, feature.paths)) ||
    below(
      path,
      OTHER_SUITES.map(([prefix]) => prefix),
    )
  );
}

/**
 * Selects features and suites.
 * @param root - Repository root, whose `runtime-features.sh` names the suites.
 * @param paths - Changed paths, or undefined for everything.
 * @returns The selection, in the order of the table and of the suites.
 */
export function selectCore(root: string, paths: readonly string[] | undefined): CoreSelection {
  const known = suiteNames(root);
  const features = Object.entries(ROWS);
  if (paths === undefined || paths.some((path) => below(path, SHARED_PATHS)))
    return { features: features.map(([name]) => name), suites: known, coreTests: [] };
  const selected = features.filter(([, feature]) =>
    paths.some((path) => below(path, feature.paths)),
  );
  const files = new Set(selected.flatMap(([, feature]) => filesOf(feature)));
  const wanted = new Set([
    ...selected.flatMap(([, feature]) => feature.suites ?? []),
    ...OTHER_SUITES.filter(([prefix]) => paths.some((path) => path.startsWith(prefix))).map(
      ([, suite]) => suite,
    ),
  ]);
  for (const suite of known) {
    const lines = TIER_1.map((runtime) => suiteLines(root, suite, runtime)).join("\n");
    if ([...files].some((file) => runsFile(lines, file))) wanted.add(suite);
  }
  return {
    features: selected.map(([name]) => name),
    suites: known.filter((suite) => wanted.has(suite)),
    coreTests: [...files].flatMap((file) => CORE_APP_TESTS.exec(file)?.[1] ?? []).sort(),
  };
}

function filesOf(feature: FeatureCoverage): readonly string[] {
  return TIER_1.flatMap((runtime) => {
    const tests = feature.tests[runtime];
    return "notOffered" in tests ? [] : tests;
  });
}

if (import.meta.main) {
  const paths = process.argv.includes("--all")
    ? undefined
    : readFileSync(0, "utf8")
        .split("\n")
        .filter((path) => path !== "");
  const selection = selectCore(join(import.meta.dir, ".."), paths);
  console.log(`features=${JSON.stringify(selection.features)}`);
  console.log(`suites=${JSON.stringify(selection.suites)}`);
  console.log(`core_tests=${selection.coreTests.join(",")}`);
}
