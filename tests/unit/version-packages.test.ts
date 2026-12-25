/** Checks release changelog rendering and that certification or documentation failure prevents an incomplete candidate from reaching release notes. */
import { expect, test } from "bun:test";
import {
  changelogSection,
  classifyChange,
  releasedPackages,
  renderActionChangelog,
  renderChangelog,
} from "../../scripts/version-packages.ts";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("the release train promotes Unreleased into Breaking, New and Fixed groups", () => {
  expect(
    renderChangelog(
      "# Changelog\n\n## Unreleased — Breaking\n\n- Existing change.\n\n## 0.0.0\n\n- Bootstrap.\n",
      "0.0.1",
      [
        { kind: "Fixed", summary: "`relkit dev` keeps the last good build." },
        { kind: "New", summary: "Functions accept Valibot contracts." },
        { kind: "Fixed", summary: "Existing change." },
        {
          kind: "Breaking",
          summary:
            "Export the builder as `s`. [Migration](https://relkit.dev/docs/guides/migrate/0-9)",
        },
      ],
    ),
  ).toBe(
    "# Changelog\n\n## Unreleased\n\n## 0.0.1 — Breaking\n\n- Existing change.\n\n### Breaking\n\n- Export the builder as `s`. [Migration](https://relkit.dev/docs/guides/migrate/0-9)\n\n### New\n\n- Functions accept Valibot contracts.\n\n### Fixed\n\n- `relkit dev` keeps the last good build.\n\n## 0.0.0\n\n- Bootstrap.\n",
  );
});

test("the release heading carries the release date the docs read", () => {
  expect(renderChangelog("# Changelog\n\n## Unreleased\n\n- A.\n", "1.0.0", [], "2026-12-11")).toBe(
    "# Changelog\n\n## Unreleased\n\n## 1.0.0 (2026-12-11)\n\n- A.\n",
  );
});

test("changesets are grouped by prefix, then by bump, and kept on one line", () => {
  expect(
    classifyChange({
      summary: "New: Add\n`relkit mcp`.",
      releases: [{ name: "a", type: "patch" }],
    }),
  ).toEqual({ kind: "New", summary: "Add `relkit mcp`." });
  expect(
    classifyChange({ summary: "Adds a hook.", releases: [{ name: "a", type: "minor" }] }),
  ).toEqual({ kind: "New", summary: "Adds a hook." });
  expect(
    classifyChange({ summary: "Fix a crash.", releases: [{ name: "a", type: "patch" }] }),
  ).toEqual({ kind: "Fixed", summary: "Fix a crash." });
  expect(() =>
    classifyChange({ summary: "Rename `z` to `s`.", releases: [{ name: "a", type: "major" }] }),
  ).toThrow("Breaking change has no migration link or new form");
  expect(
    classifyChange({
      summary: "Breaking: Before: `z` After: `s`.",
      releases: [{ name: "a", type: "minor" }],
    }),
  ).toEqual({ kind: "Breaking", summary: "Before: `z` After: `s`." });
});

test("a release section is read back for the release notes", () => {
  const changelog =
    "# Changelog\n\n## Unreleased\n\n## 0.0.2\n\n### New\n\n- A.\n\n## 0.0.1\n\n- B.\n";
  expect(changelogSection(changelog, "0.0.2")).toBe("### New\n\n- A.");
  expect(changelogSection(changelog, "0.0.3")).toBeUndefined();
});

test("the Changesets action receives an untracked package changelog", () => {
  expect(renderActionChangelog("relkit", "0.0.1")).toBe(
    "# relkit\n\n## 0.0.1\n\nSee the root CHANGELOG.md for this release batch.\n",
  );
});

test.each(["documentation", "examples", "certification"])(
  "versioning stops before release notes when %s fails",
  async (stage) => {
    const fixture = await mkdtemp(join(tmpdir(), "relkit-version-certification-"));
    try {
      await mkdir(join(fixture, "scripts"));
      for (const file of [
        "version-packages.ts",
        "workspace-packages.ts",
        "release-plan.ts",
        "release-templates.ts",
        "catalog-manifest.ts",
        "catalog-manifest.types.ts",
      ])
        await copyFile(
          resolve(import.meta.dir, "../../scripts", file),
          join(fixture, "scripts", file),
        );
      await writeFile(
        join(fixture, "package.json"),
        JSON.stringify({
          name: "version-fixture",
          private: true,
          type: "module",
          scripts: { "version:docs": "bun scripts/version-docs.ts" },
        }),
      );
      await writeFile(
        join(fixture, "CHANGELOG.md"),
        "# Changelog\n\n## Unreleased\n\n- Change.\n\n## 0.0.0\n",
      );
      await mkdir(join(fixture, ".changeset"));
      await mkdir(join(fixture, "node_modules/create-relkit"), { recursive: true });
      for (const file of ["catalog-resolution.ts", "catalog-resolution.types.ts"])
        await copyFile(
          resolve(import.meta.dir, "../../packages/create-relkit/src", file),
          join(fixture, "node_modules/create-relkit", file),
        );
      await writeFile(
        join(fixture, "node_modules/create-relkit/package.json"),
        JSON.stringify({
          name: "create-relkit",
          exports: { "./catalog-resolution": "./catalog-resolution.ts" },
        }),
      );
      for (const name of ["minimal", "api", "agent", "tasks", "fullstack"]) {
        await mkdir(join(fixture, "templates/default/v1", name), { recursive: true });
        await writeFile(join(fixture, "templates/default/v1", name, "package.json"), "{}");
      }
      await mkdir(join(fixture, "node_modules/@changesets/cli"), { recursive: true });
      await writeFile(
        join(fixture, "node_modules/@changesets/cli/bin.js"),
        `
      if (process.argv.includes("status")) await Bun.write(process.argv.at(-1), JSON.stringify({
        changesets: [{ summary: "Change." }], releases: [{ name: "create-relkit", newVersion: "9.9.9" }]
      }));
    `,
      );
      await writeFile(
        join(fixture, "scripts/sync-release.ts"),
        'await Bun.write("synced", "yes");',
      );
      await writeFile(
        join(fixture, "scripts/certify-create.ts"),
        'await Bun.write("certified", await Bun.file("documented").text()); process.exit(1);',
      );
      await writeFile(
        join(fixture, "scripts/version-docs.ts"),
        `await Bun.write("documented", await Bun.file("synced").text()); process.exit(${stage === "documentation" ? 1 : 0});`,
      );
      await writeFile(
        join(fixture, "scripts/version-examples.ts"),
        `await Bun.write("graphed", await Bun.file("synced").text()); process.exit(${stage === "examples" ? 1 : 0});`,
      );
      await writeFile(
        join(fixture, "scripts/release-check.ts"),
        'await Bun.write("RELEASE_NOTES.md", "must not run");',
      );
      const child = Bun.spawn([process.execPath, "scripts/version-packages.ts"], {
        cwd: fixture,
        env: { ...process.env, GITHUB_ACTIONS: "true" },
        stdout: "pipe",
        stderr: "pipe",
      });
      const [code, , stderr] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      expect(code).not.toBe(0);
      expect(stderr).toContain(
        {
          documentation: "version:docs",
          examples: "scripts/version-examples.ts",
          certification: "scripts/certify-create.ts",
        }[stage]!,
      );
      // Docs run first: certification pins template bytes that docs generation writes.
      expect(await readFile(join(fixture, "documented"), "utf8")).toBe("yes");
      // Examples run after docs, which build the CLI that checks them.
      expect(await Bun.file(join(fixture, "graphed")).exists()).toBe(stage !== "documentation");
      expect(await Bun.file(join(fixture, "certified")).exists()).toBe(stage === "certification");
      expect(await Bun.file(join(fixture, "RELEASE_NOTES.md")).exists()).toBe(false);
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  },
);

test("a private package Changesets leaves at none is not released, though it reports a version", () => {
  const releases = [
    { name: "relkit", type: "minor", newVersion: "1.5.0" },
    { name: "relkit-moyasar", type: "none", newVersion: "0.1.0" },
    { name: "@relkit/example-commerce", type: "none" },
  ];
  expect(releasedPackages({ releases })).toEqual([{ name: "relkit", version: "1.5.0" }]);
  expect(() => releasedPackages({ releases: [{ name: "relkit", type: "patch" }] })).toThrow(
    "Missing next version: relkit",
  );
});
