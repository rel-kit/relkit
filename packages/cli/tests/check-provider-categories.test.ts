/**
 * `relkit check` and the two forms of `providers` (design D24): the flat map is reported once as
 * `RELKIT_DEPRECATED_PROVIDER_MAP`, with the category form of the same entries, at the level of
 * `check.deprecated`; the category form is not reported; an adapter in the wrong category and the
 * two forms in one object fail with `RELKIT_PROVIDER_CATEGORY`.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { checkProjectEffect } from "../src/commands/check.js";
import { projectCapabilitiesLayer } from "../src/services/project-capabilities.js";
import { linkEmailEngine } from "./template-project.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

/**
 * Copies the minimal application with one Resend adapter and the given `providers` and `check`.
 * @param providers - The `providers` value as written.
 * @param check - The `check` value as written, if any.
 * @returns The project root.
 */
async function project(providers: string, check?: string): Promise<string> {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await linkEmailEngine(root);
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { defineApp, defineEnv, envVar } from "relkit";
import { resend } from "@relkit/resend";

const mailer = resend();
const env = defineEnv({ SERVICE_PORT: envVar.port().default(3000) });
export default defineApp({
  id: "minimal-app",
  env,
  providers: ${providers},${check === undefined ? "" : `\n  check: ${check},`}
});
`,
  );
  return root;
}

function check(projectRoot: string) {
  return Effect.runPromise(
    checkProjectEffect({ projectRoot }).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
}

const coded = (result: Awaited<ReturnType<typeof check>>, code: string) =>
  result.diagnostics.filter((diagnostic) => diagnostic.code === code);

test("the flat map warns once with the category form of the same entries", async () => {
  const result = await check(await project("{ marketing: mailer }"));
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, "RELKIT_DEPRECATED_PROVIDER_MAP")).toEqual([
    expect.objectContaining({
      severity: "warning",
      file: "relkit.config.ts",
      message:
        "providers is a flat map. Group its entries by category, keeping each key: providers: { email: { marketing: … } }.",
    }),
  ]);
});

test("a push adapter written as the flat map is told the category form", async () => {
  const root = await project("{ push: fcm() }");
  const config = join(root, "relkit.config.ts");
  const text = await readFile(config, "utf8");
  await writeFile(config, `import { fcm } from "@relkit/fcm";\n${text}`);
  const result = await check(root);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, "RELKIT_DEPRECATED_PROVIDER_MAP")).toEqual([
    expect.objectContaining({
      message: expect.stringContaining("providers: { push: { push: … } }"),
    }),
  ]);
});

test('check.deprecated: "error" fails on the flat map', async () => {
  const result = await check(await project("{ marketing: mailer }", '{ deprecated: "error" }'));
  expect(result.ok).toBe(false);
  expect(coded(result, "RELKIT_DEPRECATED_PROVIDER_MAP")).toEqual([
    expect.objectContaining({ severity: "error" }),
  ]);
});

test("the category form is not reported", async () => {
  const result = await check(await project("{ email: { marketing: mailer } }"));
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, "RELKIT_DEPRECATED_PROVIDER_MAP")).toEqual([]);
});

test("an adapter in the wrong category fails with RELKIT_PROVIDER_CATEGORY", async () => {
  const result = await check(await project("{ jobs: { main: mailer } }"));
  expect(result.ok).toBe(false);
  expect(coded(result, "RELKIT_PROVIDER_CATEGORY")).toEqual([
    expect.objectContaining({
      severity: "error",
      message: "providers.jobs.main serves email.",
      suggestion: "Move the entry to providers.email.",
    }),
  ]);
});

test("the two forms in one object fail and name both keys", async () => {
  const result = await check(await project("{ default: mailer, email: { marketing: mailer } }"));
  expect(result.ok).toBe(false);
  expect(coded(result, "RELKIT_PROVIDER_CATEGORY")).toEqual([
    expect.objectContaining({
      message: expect.stringContaining("default is an entry and email is a category"),
    }),
  ]);
});
