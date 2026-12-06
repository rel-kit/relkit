import { existsSync } from "node:fs";
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCatalog, patchRegistrations } from "../../scripts/build-catalog.ts";
import { stageReleaseRoot } from "../../scripts/release-stage.ts";

test("catalog metadata pins dependencies and keeps the root patch registrations", () => {
  const manifest = {
    catalog: { effect: "4.0.1", "@effect/sql-pg": "4.0.1" },
    patchedDependencies: { "other@1.0.0": "other.patch" },
  };
  expect(buildCatalog(manifest)).toEqual({
    dependencies: manifest.catalog,
    effectVersion: "4.0.1",
  });
  expect(patchRegistrations(manifest)).toEqual({ "other@1.0.0": "other.patch" });
  expect(() =>
    buildCatalog({ catalog: { ...manifest.catalog, "@effect/sql-pg": "4.0.0" } }),
  ).toThrow("companion version differs");
});

test("release staging provides catalogs, overrides, and patch bytes before installation", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-release-root-"));
  const staging = await mkdtemp(join(tmpdir(), "relkit-release-stage-test-"));
  const manifest = {
    catalog: { effect: "4.0.1" },
    catalogs: { peer: { react: ">=18.0.0" } },
    overrides: { effect: "catalog:" },
    patchedDependencies: { "dependency@1.0.0": "patches/dependency.patch" },
    packageManager: "bun@1.3.10",
  };
  try {
    await mkdir(join(root, "patches"));
    await writeFile(join(root, "patches/dependency.patch"), "patch bytes\n");
    await mkdir(join(root, "tools/tool/node_modules/dependency"), { recursive: true });
    await writeFile(join(root, "tools/tool/package.json"), '{"name":"tool","private":true}\n');
    await stageReleaseRoot(root, staging, manifest);
    expect(JSON.parse(await readFile(join(staging, "package.json"), "utf8"))).toEqual({
      ...manifest,
      private: true,
      workspaces: ["packages/*", "tools/*"],
    });
    expect(await readFile(join(staging, "tools/tool/package.json"), "utf8")).toContain("tool");
    expect(existsSync(join(staging, "tools/tool/node_modules"))).toBe(false);
    expect(await readFile(join(staging, "patches/dependency.patch"), "utf8")).toBe("patch bytes\n");
    await expect(
      stageReleaseRoot(root, staging, {
        ...manifest,
        patchedDependencies: { unsafe: "../outside.patch" },
      }),
    ).rejects.toThrow("escapes");
  } finally {
    await Promise.all([root, staging].map((path) => rm(path, { recursive: true, force: true })));
  }
});
