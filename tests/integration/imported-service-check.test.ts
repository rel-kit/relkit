/**
 * `relkit check` on a broken import (tasks 3.7, 3.8, 3.13): props the schema rejects and a required
 * hook without an implementation stop the check with their codes, naming the package.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

/** Rewrites the import's `service.ts` of an application copy. */
async function edit(root: string, change: (text: string) => string): Promise<void> {
  const file = join(root, "src/services/payments/service.ts");
  await writeFile(file, change(await readFile(file, "utf8")));
}

test("a missing prop and a missing hook stop the check", async () => {
  const packageRoot = await builtPackage();
  const noProp = await importingApp(packageRoot);
  await edit(noProp, (text) => text.replace(/props: \{[^}]*\},/u, "props: {},"));
  const props = await cli(noProp, "check");
  expect(props.code).not.toBe(0);
  expect(props.output).toContain("RELKIT_SERVICE_IMPORT_PROPS_INVALID");
  expect(props.output).toContain("@acme/moyasar");
  expect(props.output).toContain("callbackUrl");

  const noHook = await importingApp(packageRoot);
  await edit(noHook, (text) => text.replace(/hooks: \{[\s\S]*?\n {2}\},/u, ""));
  const hooks = await cli(noHook, "check");
  expect(hooks.code).not.toBe(0);
  expect(hooks.output).toContain("RELKIT_SERVICE_IMPORT_HOOK_MISSING");
  expect(hooks.output).toContain("getCustomer");
}, 180_000);
