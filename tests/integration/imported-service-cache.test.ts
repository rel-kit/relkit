/**
 * The check cache and imports (design D25, task 3.14): upgrading an imported package, without
 * touching the application, evaluates the check again; an unchanged package hits.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

const HIT = /cache {2}hit/u;

test("an upgraded import evaluates the check again", async () => {
  const packageRoot = await builtPackage();
  const root = await importingApp(packageRoot);
  expect((await cli(root, "check")).code).toBe(0);
  const unchanged = await cli(root, "check");
  expect(unchanged.output).toMatch(HIT);
  const manifest = join(packageRoot, "package.json");
  const text = await readFile(manifest, "utf8");
  await writeFile(manifest, text.replace('"version": "1.2.0"', '"version": "1.3.0"'));
  const upgraded = await cli(root, "check");
  expect(upgraded.code, upgraded.output).toBe(0);
  expect(upgraded.output).not.toMatch(HIT);
}, 180_000);
