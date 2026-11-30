/** The scheduled upstream job chooses each end of the ranges and names what failed in its issue. */
import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import {
  applyUpstream,
  chooseVersion,
  selectUpstream,
  upstreamIssue,
  UPSTREAM_AGENT_PACKAGES,
  type RootCatalogs,
} from "../../scripts/upstream-agents.js";

const published = [
  "1.5.9",
  "1.5.10",
  "1.6.0-rc.1",
  "1.6.8",
  "1.7.0",
  "2.0.0-alpha.1",
  "2.0.0",
  "2.1.0",
];
const range = ">=1.5.10 <2.0.0";

test("each set takes its end of the range", () => {
  expect(chooseVersion("lower", range, published)).toBe("1.5.10");
  expect(chooseVersion("newest", range, published)).toBe("1.7.0");
  expect(chooseVersion("outside", range, published)).toBe("2.0.0");
  expect(chooseVersion("outside", range, ["1.5.10", "1.7.0"])).toBeNull();
});

test("the root catalog has a range and a pin for every upstream package", () => {
  const root = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  const selection = selectUpstream("lower", root as RootCatalogs, {});
  for (const name of UPSTREAM_AGENT_PACKAGES)
    expect(selection.versions[name]).toBe(selection.pins[name]!);
});

test("a failing set opens an issue that names each package and version", () => {
  // A deliberately failing fixture: the newest set with an untested langchain release.
  const root = {
    catalog: Object.fromEntries(UPSTREAM_AGENT_PACKAGES.map((name) => [name, "1.5.10"])),
    catalogs: { peer: Object.fromEntries(UPSTREAM_AGENT_PACKAGES.map((name) => [name, range])) },
  };
  const selection = selectUpstream("newest", root, { langchain: published });
  expect(applyUpstream(root, selection).catalog.langchain).toBe("1.7.0");
  const issue = upstreamIssue(selection, "https://example.test/run/1");
  expect(issue.title).toBe("Upstream agent suites fail with the newest versions in range");
  expect(issue.body).toContain("| `langchain` | `1.7.0` | pin `1.5.10` |");
  expect(issue.body).not.toContain("`deepagents`");
  expect(issue.body).toContain("https://example.test/run/1");
});
