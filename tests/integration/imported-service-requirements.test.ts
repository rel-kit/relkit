/**
 * `relkit check` on what an import needs (design D10 and D11, task 3.6): an import whose contract
 * needs a cache stops the check in an application without one, needs a name when two entries could
 * serve it, and runs on the entry its options name.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

/** Rewrites a file of an application copy. */
async function edit(root: string, path: string, change: (text: string) => string): Promise<void> {
  const file = join(root, path);
  await writeFile(file, change(await readFile(file, "utf8")));
}

/** Gives the application two cache entries, `primary` and `secondary`. */
const twoCaches = (text: string) =>
  text.replace("cache: { default: redis() }", "cache: { primary: redis(), secondary: redis() }");

test("an import's needs are met by the application's entries", async () => {
  const packageRoot = await builtPackage();

  const none = await importingApp(packageRoot);
  await edit(none, "relkit.config.ts", (text) =>
    text.replace("cache: { default: redis() },", "").replace(/import \{ redis \}.*\n/u, ""),
  );
  const missing = await cli(none, "check");
  expect(missing.code).not.toBe(0);
  expect(missing.output).toContain("RELKIT_SERVICE_IMPORT_REQUIREMENT");
  expect(missing.output).toContain("@acme/moyasar");

  const two = await importingApp(packageRoot);
  await edit(two, "relkit.config.ts", twoCaches);
  const unnamed = await cli(two, "check");
  expect(unnamed.code).not.toBe(0);
  expect(unnamed.output).toContain("RELKIT_CONNECTION_REQUIRED");
  expect(unnamed.output).toContain('cache: "primary"');

  const named = await importingApp(packageRoot);
  await edit(named, "relkit.config.ts", twoCaches);
  await edit(named, "src/services/payments/service.ts", (text) =>
    text.replace("importService(moyasar, {", 'importService(moyasar, {\n  cache: "secondary",'),
  );
  const prepared = await cli(named, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = JSON.parse(
    await readFile(join(named, ".relkit/generated/application.graph.json"), "utf8"),
  ) as { readonly nodes: readonly Readonly<Record<string, unknown>>[] };
  // The import's cache runs on the entry its options name.
  expect(graph.nodes.find((node) => node["id"] === "payments.idempotency")).toMatchObject({
    profile: "secondary",
  });
}, 240_000);
