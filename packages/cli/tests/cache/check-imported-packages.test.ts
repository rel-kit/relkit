/**
 * The check cache's view of imported packages (design D25, task 3.14): a project without an import
 * reads nothing beyond the texts the walk already holds, and an import adds its package's manifest
 * and built exports.
 */
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importedPackageFiles } from "../../src/cache/check-imported-packages.ts";

test("a project without an import reads nothing more", () => {
  const read: string[] = [];
  const text = (file: string) => {
    read.push(file);
    return 'import { defineService } from "relkit/services";\nimport { x } from "@acme/moyasar";';
  };
  expect(importedPackageFiles(["/missing/src/a.ts", "/missing/src/b.ts"], text)).toEqual([]);
  expect(read).toEqual(["/missing/src/a.ts", "/missing/src/b.ts"]);
});

test("an import adds its package's manifest and built exports", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "relkit-imports-")));
  const pkg = join(root, "node_modules", "@acme", "moyasar");
  mkdirSync(join(pkg, "dist", "services", "moyasar"), { recursive: true });
  writeFileSync(join(pkg, "package.json"), "{}");
  writeFileSync(join(pkg, "dist", "services", "moyasar", "export.js"), "");
  mkdirSync(join(root, "src"));
  const text = () => 'import { moyasar } from "@acme/moyasar";\nimportService(moyasar);';
  expect(importedPackageFiles([join(root, "src", "service.ts")], text)).toEqual([
    join(pkg, "package.json"),
    join(pkg, "dist", "services", "moyasar", "export.js"),
  ]);
});
