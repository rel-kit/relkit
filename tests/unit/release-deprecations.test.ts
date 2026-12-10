/**
 * Checks that a release deprecates only the packages in its published batch that have a
 * deprecation message, and that the beta rehearsal runs on pull requests.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { deprecationCommands, releaseDeprecations } from "../../scripts/release-deprecations.ts";

const root = resolve(import.meta.dir, "../..");

test("only deprecated packages in the published batch are deprecated", () => {
  const deprecations = { "@relkit/legacy": "Use relkit instead." };
  expect(
    deprecationCommands(
      [
        { name: "relkit", version: "1.0.0" },
        { name: "@relkit/legacy", version: "1.0.0" },
      ],
      deprecations,
    ),
  ).toEqual([["deprecate", "@relkit/legacy@1.0.0", "Use relkit instead."]]);
  expect(deprecationCommands([{ name: "relkit", version: "1.0.0" }])).toEqual([]);
  expect(releaseDeprecations).toEqual({});
});

test("publishing runs the deprecations and pull requests rehearse the beta", async () => {
  const publish = await readFile(resolve(root, "scripts/publish-release.ts"), "utf8");
  expect(publish).toContain("deprecationCommands(manifest.packages)");
  const readiness = await readFile(
    resolve(root, ".github/workflows/release-readiness.yml"),
    "utf8",
  );
  expect(readiness).toContain("bun scripts/rehearse-beta.ts");
});
