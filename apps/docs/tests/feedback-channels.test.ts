/** Checks the reader feedback channels of the docs site: the Edit link configuration and the issue template. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

test("Blume derives Edit on GitHub from the repository setting", async () => {
  const config = await readFile(resolve(root, "blume.config.ts"), "utf8");
  // Blume shows the link on every page whose source file is in the repository once `github` is set.
  expect(config).toContain('github: { owner: "rel-kit", repo: "relkit", dir: "apps/docs" }');
});

test("the documentation issue template applies the docs label and asks for the page", async () => {
  const template = await readFile(
    resolve(root, "../../.github/ISSUE_TEMPLATE/documentation.yml"),
    "utf8",
  );
  expect(template).toContain("labels: [docs]");
  const parsed = Bun.YAML.parse(template) as {
    body: { id?: string; validations?: { required?: boolean } }[];
  };
  const ids = parsed.body.map(({ id }) => id);
  expect(ids).toEqual(expect.arrayContaining(["location", "kind", "goal", "details", "version"]));
});

test("the baseline keeps a dated row for each re-measurement", async () => {
  const baseline = (await Bun.file(resolve(root, "data/docs-baseline.json")).json()) as {
    remeasurements: {
      date: string;
      release: string;
      commit: string;
      values: Record<string, unknown>;
    }[];
    measures: { id: string }[];
  };
  const ids = new Set(baseline.measures.map(({ id }) => id));
  for (const row of baseline.remeasurements) {
    expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(row.release).toMatch(/^\d+\.\d+\.\d+/u);
    expect(row.commit.length).toBeGreaterThanOrEqual(7);
    for (const id of Object.keys(row.values))
      expect(ids.has(id), `unknown measure ${id}`).toBe(true);
  }
});
