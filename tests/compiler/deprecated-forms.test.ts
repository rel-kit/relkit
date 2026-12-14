/**
 * One fixture per earlier form (design D17). Each `fixtures/deprecated-<form>` application is in the
 * current form apart from the one earlier form it is named for: `relkit check` passes on it, reports
 * that form's code and no other deprecation, so each earlier form stays tested while the rest of
 * the repository moves to the new forms. The test options and the job file have no check code:
 * the first warns when a test application starts, the second is only rewritten by `task-job`.
 */
import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import { resetDeprecationWarnings } from "relkit/diagnostics";
import { createTestApplication } from "../../packages/testing/src/index.ts";
import { checkProjectEffect } from "../../packages/cli/src/commands/check.ts";
import { projectCapabilitiesLayer } from "../../packages/cli/src/services/project-capabilities.ts";
import { taskJobRule } from "../../packages/cli/src/migration/code-rules/task-job.ts";
import { linkEmailEngine } from "../../packages/cli/tests/template-project.ts";
import { testContext } from "../../packages/cli/tests/migration/codemods/fixture.ts";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";

registerCommandCleanup();

/** The code `relkit check` reports for the earlier form each fixture keeps. */
const CHECKED_FORMS = {
  "deprecated-default-export": "RELKIT_EXPORT_DEFAULT",
  "deprecated-export-name": "RELKIT_EXPORT_NAME",
  "deprecated-id-format": "RELKIT_ID_FORMAT",
  "deprecated-key-format": "RELKIT_ID_FORMAT",
  "deprecated-dependency-imports": "RELKIT_DEPRECATED_DEPENDENCY_IMPORTS",
  "deprecated-service-member-maps": "RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS",
  "deprecated-route-exports": "RELKIT_DEPRECATED_ROUTE_EXPORTS",
  "deprecated-reference-imports": "RELKIT_DEPRECATED_REFERENCE_IMPORTS",
  "deprecated-error-instances": "RELKIT_DEPRECATED_ERROR_INSTANCES",
  "deprecated-event-id": "RELKIT_DEPRECATED_EVENT_ID",
  "deprecated-env-builder": "RELKIT_DEPRECATED_ENV_BUILDER",
  "deprecated-handle-keys": "RELKIT_DEPRECATED_HANDLE_KEYS",
  "deprecated-check-boolean": "RELKIT_DEPRECATED_CHECK_BOOLEAN",
  "deprecated-agent-subpaths": "RELKIT_DEPRECATED_AGENT_SUBPATHS",
  "deprecated-provider-map": "RELKIT_DEPRECATED_PROVIDER_MAP",
  "deprecated-agent-model": "RELKIT_DEPRECATED_AGENT_MODEL",
} as const;

/** The codes of the deprecation class: what `check.deprecated` and `check.idFormat` set. */
const DEPRECATION = /^RELKIT_(?:DEPRECATED_\w+|EXPORT_DEFAULT|EXPORT_NAME|ID_FORMAT)$/u;
const REPORTER = Symbol.for("relkit.diagnostics.reporter");

/** Copies a fixture with the workspace packages linked and checks it as `relkit check` does. */
async function checked(fixture: string) {
  const root = await copyProject(`tests/compiler/fixtures/${fixture}`);
  await linkEmailEngine(root);
  const result = await Effect.runPromise(
    checkProjectEffect({ projectRoot: root }).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
  const codes = result.diagnostics.map(({ code }) => code).filter((code) => DEPRECATION.test(code));
  return { root, result, codes: [...new Set(codes)] };
}

for (const [fixture, code] of Object.entries(CHECKED_FORMS)) {
  test(`${fixture} keeps working and reports only ${code}`, async () => {
    const { result, codes } = await checked(fixture);
    expect(result.ok, JSON.stringify(result.diagnostics, null, 2)).toBe(true);
    expect(codes).toEqual([code]);
  }, 60_000);
}

test('deprecated-test-providers starts with resourceProviders: "fake" and warns once', async () => {
  const { root, result, codes } = await checked("deprecated-test-providers");
  expect(result.ok, JSON.stringify(result.diagnostics, null, 2)).toBe(true);
  expect(codes).toEqual([]);
  const warnings: { readonly code: string }[] = [];
  resetDeprecationWarnings();
  Reflect.set(globalThis, REPORTER, (warning: { readonly code: string }) => warnings.push(warning));
  try {
    const config = (await import(pathToFileURL(join(root, "relkit.config.ts")).href)) as {
      readonly default: Parameters<typeof createTestApplication>[0];
    };
    // The earlier form: fakes for every resource, where `fakes: "all"` asks for them now.
    const app = await createTestApplication(config.default, {
      projectRoot: root,
      resourceProviders: "fake",
    } as never);
    await app.close();
  } finally {
    Reflect.deleteProperty(globalThis, REPORTER);
  }
  expect(warnings.map(({ code }) => code)).toEqual(["RELKIT_DEPRECATED_TEST_PROVIDERS"]);
}, 60_000);

test("deprecated-job-file keeps working, and rule task-job folds it into its task", async () => {
  const { root, result, codes } = await checked("deprecated-job-file");
  expect(result.ok, JSON.stringify(result.diagnostics, null, 2)).toBe(true);
  expect(codes).toEqual([]);
  const files = await readdir(join(root, "src"), { recursive: true, withFileTypes: true });
  const sources = new Map<string, string>();
  for (const file of files.filter((entry) => entry.isFile())) {
    const path = join(file.parentPath, file.name);
    sources.set(relative(root, path).replaceAll("\\", "/"), await readFile(path, "utf8"));
  }
  const job = "src/services/hello/jobs/count-greetings.job.ts";
  const rewritten = taskJobRule.apply(
    { path: job, text: sources.get(job)! },
    testContext({ sources }),
  );
  expect(rewritten).toMatchObject({ removed: true });
}, 60_000);
