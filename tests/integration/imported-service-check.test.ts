/**
 * `relkit check` on a broken import (tasks 3.7, 3.8, 3.13): props the schema rejects, a required hook
 * without an implementation, a contract of an unknown format and a package with its own `relkit` stop
 * the check with their codes, naming the package.
 */
import { expect, test } from "bun:test";
import { mkdir, readdir, readFile, symlink, unlink, writeFile } from "node:fs/promises";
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
  // The diagnostic carries the import's own code, not the evaluator's.
  expect(props.output).toContain("error RELKIT_SERVICE_IMPORT_PROPS_INVALID:");
  expect(props.output).toContain("@acme/moyasar");
  expect(props.output).toContain("callbackUrl");

  const noHook = await importingApp(packageRoot);
  await edit(noHook, (text) => text.replace(/hooks: \{[\s\S]*?\n {2}\},/u, ""));
  const hooks = await cli(noHook, "check");
  expect(hooks.code).not.toBe(0);
  // The diagnostic carries the import's own code, not the evaluator's.
  expect(hooks.output).toContain("error RELKIT_SERVICE_IMPORT_HOOK_MISSING:");
  expect(hooks.output).toContain("getCustomer");
}, 180_000);

/** The built `export.js` of a package: the file that attaches the contract. */
async function builtExport(packageRoot: string): Promise<string> {
  const files = await readdir(join(packageRoot, "dist"), { recursive: true });
  for (const file of files.filter((name) => name.endsWith("export.js"))) {
    const path = join(packageRoot, "dist", file);
    if ((await readFile(path, "utf8")).includes("__relkit_attach(")) return path;
  }
  throw new Error("The fixture package has no built export.");
}

test("an unknown contract format and a package's own relkit stop the check", async () => {
  const later = await builtPackage();
  const file = await builtExport(later);
  await writeFile(
    file,
    (await readFile(file, "utf8")).replace('"formatVersion":1', '"formatVersion":2'),
  );
  const format = await cli(await importingApp(later), "check");
  expect(format.code).not.toBe(0);
  // The diagnostic carries the import's own code, not the evaluator's.
  expect(format.output).toContain("error RELKIT_SERVICE_IMPORT_CONTRACT_VERSION:");

  // The package installs relkit of its own: its own package.json, the same code.
  const own = await builtPackage();
  const copy = join(own, "node_modules", "relkit");
  // The copy links the workspace's relkit; remove the link itself, never what it points at.
  await unlink(copy).catch(() => undefined);
  await mkdir(copy, { recursive: true });
  const relkit = join(import.meta.dir, "../../packages/relkit");
  await writeFile(join(copy, "package.json"), await readFile(join(relkit, "package.json"), "utf8"));
  await symlink(join(relkit, "dist"), join(copy, "dist"), "dir");
  const copied = await cli(await importingApp(own), "check");
  expect(copied.code).not.toBe(0);
  // The diagnostic carries the import's own code, not the evaluator's.
  expect(copied.output).toContain("error RELKIT_SERVICE_IMPORT_RUNTIME_COPY:");
  expect(copied.output).toContain("@acme/moyasar");
}, 180_000);
