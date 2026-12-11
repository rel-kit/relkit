/** Versioning adds a measured template to the creation table only when it measured the versioned bytes; anything else leaves the minimal-only table. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assembleCapabilities, leftOutNotices } from "../../scripts/create-capability-assembly.ts";
import { templateDigest } from "../../scripts/release-create-evidence.ts";
import { entry as base, report } from "../fixtures/create-certification.ts";

const root = await mkdtemp(join(tmpdir(), "relkit-capability-assembly-"));
afterAll(() => rm(root, { recursive: true, force: true }));

for (const template of ["minimal", "api", "agent", "fullstack", "tasks"]) {
  await mkdir(join(root, "templates/default/v1", template), { recursive: true });
  await writeFile(join(root, "templates/default/v1", template, "package.json"), `"${template}"\n`);
}

const identityFor = (template: string) => ({
  ...base.identity,
  template: `default/v1/${template}`,
});

/** Writes one template's measurement as `create-capability-table.ts measure` does. */
async function measured(results: string, template: string, change?: (result: any) => void) {
  const directory = join(results, template);
  await mkdir(directory, { recursive: true });
  const result = {
    template,
    status: "tested",
    entry: {
      template,
      examples: true,
      identity: identityFor(template),
      templateDigest: await templateDigest(join(root, "templates/default/v1", template)),
      freshEvidence: `${template}/fresh.json`,
      restartEvidence: `${template}/restart.json`,
    },
  };
  change?.(result);
  await writeFile(join(directory, "result.json"), JSON.stringify(result));
  for (const set of ["fresh", "restart"] as const)
    await writeFile(join(directory, `${set}.json`), JSON.stringify(report(set, true)));
}

test("without a results directory the table keeps the minimal entry and names the rest", async () => {
  const assembly = await assembleCapabilities(root, base, join(root, "absent"), identityFor);
  expect(assembly.entries).toEqual([base]);
  expect(assembly.omitted).toEqual(
    (["api", "agent", "fullstack", "tasks"] as const).map((template) => ({
      template,
      reason: "not measured: no result.json",
    })),
  );
});

test("only results that measured the versioned bytes become entries", async () => {
  const results = join(root, "results");
  await measured(results, "api");
  await mkdir(join(results, "agent"), { recursive: true });
  await writeFile(join(results, "agent/result.json"), "{ truncated");
  await measured(results, "fullstack", (result) => {
    result.entry.templateDigest = "0".repeat(64);
  });
  await measured(results, "tasks", (result) => {
    result.entry.identity = { ...result.entry.identity, release: "9.9.8" };
  });
  // A result for the base template never replaces the entry versioning measured itself.
  await measured(results, "minimal", (result) => {
    result.entry.templateDigest = "f".repeat(64);
  });
  const assembly = await assembleCapabilities(root, base, results, identityFor);
  expect(assembly.entries.map((entry) => entry.template)).toEqual(["minimal", "api"]);
  expect(assembly.entries[0]).toBe(base);
  expect(assembly.entries[1]).toMatchObject({
    template: "api",
    identity: identityFor("api"),
    freshEvidence: "create-capabilities/9.9.9/api/fresh.json",
    restartEvidence: "create-capabilities/9.9.9/api/restart.json",
  });
  const reasons = Object.fromEntries(assembly.omitted.map((item) => [item.template, item.reason]));
  expect(reasons.agent).toStartWith("unreadable result.json:");
  expect(reasons.fullstack).toStartWith(`measured other template bytes: digest ${"0".repeat(64)}`);
  expect(reasons.tasks).toStartWith("measured another candidate:");
});

test("a failed measurement or a report that fails validation is left out with its reason", async () => {
  const results = join(root, "failed");
  await mkdir(join(results, "api"), { recursive: true });
  await writeFile(
    join(results, "api/result.json"),
    JSON.stringify({ template: "api", status: "untested", reason: "docker pull failed (1)" }),
  );
  await measured(results, "agent");
  const exited = report("fresh", true);
  exited.readiness!.passed = false;
  exited.attempts[1]!.sample.outcome = "child-exited";
  exited.attempts[1]!.sample.exitCode = 1;
  await writeFile(join(results, "agent/fresh.json"), JSON.stringify(exited));
  const assembly = await assembleCapabilities(root, base, results, identityFor);
  expect(assembly.entries).toEqual([base]);
  const reasons = Object.fromEntries(assembly.omitted.map((item) => [item.template, item.reason]));
  expect(reasons.api).toBe("measurement failed: docker pull failed (1)");
  expect(reasons.agent).toBe(
    "fresh readiness verdict (run 2: child-exited, exit code 1): expected true, got false",
  );
});

test("missing measurements are one plain line in a rehearsal and a warning each when expected", () => {
  const leftOut = [
    { template: "api", reason: "not measured: no result.json" },
    { template: "agent on Node 22", reason: "not run: no report" },
    { template: "tasks", reason: "measured other template bytes: digest a is not b" },
  ];
  const rehearsal = leftOutNotices(leftOut, false);
  // A provided measurement that was rejected always warns.
  expect(rehearsal.warnings).toEqual([
    "tasks is left out of the creation table: measured other template bytes: digest a is not b",
  ]);
  expect(rehearsal.log).toBe(
    "No creation measurements were provided for 2 template runs; the table records the default template and any provided measurement.",
  );
  expect(leftOutNotices(leftOut.slice(0, 2), false).warnings).toEqual([]);
  const release = leftOutNotices(leftOut, true);
  expect(release.warnings).toEqual([
    "api is left out of the creation table: not measured: no result.json",
    "agent on Node 22 is left out of the creation table: not run: no report",
    "tasks is left out of the creation table: measured other template bytes: digest a is not b",
  ]);
  expect(release.log).toBeUndefined();
  expect(leftOutNotices([], false)).toEqual({ warnings: [] });
});
