/** Checks the creation evidence summary (and full reports after certification), lightweight wrapper publication order and stable release notes. */
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { METRICS_URL, releaseNotes } from "../../scripts/release-check.ts";
import { publicationOrder } from "../../scripts/release-check-artifacts.ts";
import { checkManifests, packages, readJson, root } from "../../scripts/release-check-support.ts";
import { validateCreationReport } from "../../scripts/release-create-evidence.ts";
import { CREATION_SUMMARIES, EVIDENCE_REPORTS } from "../../scripts/release-evidence.ts";
import { expectedTemplateScripts, packedTemplates } from "../../scripts/release-templates.ts";
import {
  assertCreateCapability,
  currentCreateCapabilityIdentity,
  CREATE_CAPABILITY_TABLE,
} from "../../packages/create-relkit/src/create-capabilities.ts";

test("release template contracts start the built server through relkit start", async () => {
  for (const template of packedTemplates) {
    const manifest = await readJson(join(root, "templates/default/v1", template, "package.json"));
    const scripts = expectedTemplateScripts(template);
    expect(scripts).toEqual(manifest.scripts);
    // A package builds a library and has no server to start.
    expect(manifest.scripts.start).toBe(template === "package" ? undefined : "relkit start");
  }
});

/**
 * True on a versioned commit, where the table records the bytes being released. With changesets
 * pending, main has moved past the recorded release; versioning measures again (see
 * create-capabilities.test.ts).
 */
const versioned = readdirSync(join(root, ".changeset")).every(
  (name) => !name.endsWith(".md") || name === "README.md",
);

test.skipIf(!versioned)("the release records default creation for its actual tool identity", () => {
  expect(CREATE_CAPABILITY_TABLE.entries[0]?.identity).toEqual(currentCreateCapabilityIdentity());
});

test("the release reports default creation as tested for a Bun project", () => {
  expect(() =>
    assertCreateCapability(
      { template: "minimal", examples: true },
      { ...CREATE_CAPABILITY_TABLE.entries[0]!.identity, packageManager: "bun" },
    ),
  ).not.toThrow();
});

for (const set of ["fresh", "restart"] as const) {
  test(`the release keeps a passing ${set} summary and, after certification, its complete report`, async () => {
    const entry = CREATE_CAPABILITY_TABLE.entries[0]!;
    const summary = readFileSync(
      join(root, CREATION_SUMMARIES, `${entry.identity.release}.md`),
      "utf8",
    );
    expect(summary).toMatch(
      new RegExp(`^\\|\\s*${set}\\s*\\|\\s*20\\s*\\|\\s*passed\\s*\\|`, "mu"),
    );
    // Full reports exist only where certification ran; CI uploads them as artifacts.
    const path = join(root, EVIDENCE_REPORTS, entry[`${set}Evidence`]);
    if (existsSync(path))
      expect(() =>
        validateCreationReport(JSON.parse(readFileSync(path, "utf8")), entry, set),
      ).not.toThrow();
  });
}

test("publishes the core package before the creator that depends on it", async () => {
  const items = await packages();
  const wrapper = items.find((item) => item.name === "relkit");
  expect(wrapper).toBeDefined();
  const manifest = await readJson(join(root, "package.json"));
  const checked = checkManifests(items, manifest);
  expect(checked.summary.find((item) => item.name === "relkit")?.workspaceDependencies).toEqual([]);
  const ordered = publicationOrder(items).map((item) => item.name);
  expect(ordered.indexOf("relkit")).toBeLessThan(ordered.indexOf("create-relkit"));
  expect(() =>
    checkManifests(
      items.map((item) =>
        item.name === "@relkit/ai-sdk" ? { ...item, name: "@relkit/legacy-ai-sdk" } : item,
      ),
      manifest,
    ),
  ).toThrow("Package name mismatch: integrations/packages/ai-sdk");
});

test("tracked release notes exclude rebuild-dependent tarball hashes", () => {
  const notes = releaseNotes({
    version: "0.0.1",
    inputFingerprint: "input",
    packageManager: "bun@1.3.10",
    packages: [
      {
        name: "relkit",
        version: "0.0.1",
        exports: { ".": "./dist/index.js" },
        dependencyFields: { dependencies: {} },
      },
    ],
    templates: [],
    artifacts: [{ sha256: "unstable-hash", integrity: "unstable-integrity" }],
  });

  expect(notes).not.toContain("unstable-hash");
  expect(notes).not.toContain("unstable-integrity");
  expect(notes).toContain("attached\nrelease manifest and checksum files");
  expect(notes).toContain("Archive checks run during publication");
  expect(notes).not.toContain("packed-artifact, template, declaration");
  expect(notes).toContain("## Changes\n\nNo changelog entry for this release.");
});

test("release notes link the metrics page", () => {
  const notes = releaseNotes({
    version: "0.0.3",
    inputFingerprint: "input",
    packageManager: "bun@1.3.10",
    packages: [],
    templates: [],
  });
  expect(METRICS_URL).toBe("https://relkit.dev/docs/metrics");
  expect(notes).toContain("## Metrics");
  expect(notes).toContain(`[metrics page](${METRICS_URL})`);
});

test("release notes list the release's changelog groups", () => {
  const notes = releaseNotes({
    version: "0.0.2",
    inputFingerprint: "input",
    packageManager: "bun@1.3.10",
    changes:
      "### Breaking\n\n- Rename. [Migration](https://relkit.dev/docs/guides/migrate)\n\n### Fixed\n\n- Fix.",
    packages: [],
    templates: [],
  });
  expect(notes).toContain(
    "## Changes\n\n### Breaking\n\n- Rename. [Migration](https://relkit.dev/docs/guides/migrate)\n\n### Fixed\n\n- Fix.\n",
  );
});
