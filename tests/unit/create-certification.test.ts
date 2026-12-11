/** Verifies strict legacy admission and transactional capability/evidence restoration when candidate certification fails. */
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { certifyCreation } from "../../scripts/certify-create.ts";
import { assembleCapabilities } from "../../scripts/create-capability-assembly.ts";
import { assembleNodeCapabilities } from "../../scripts/create-capability-node.ts";
import {
  failureReason,
  templateDigest,
  validateCreationReport,
} from "../../scripts/release-create-evidence.ts";
import { entry, report } from "../fixtures/create-certification.ts";

const root = resolve(import.meta.dir, "../..");

test("certification requires all original packed attempts and exact identities", () => {
  for (const set of ["fresh", "restart"] as const) {
    expect(() => validateCreationReport(report(set), entry, set)).not.toThrow();
    for (const mutate of [
      (value: ReturnType<typeof report>) => {
        value.fixture.version = "0.0.0";
      },
      (value: ReturnType<typeof report>) => {
        value.identity.cli.version = "0.0.0";
      },
      (value: ReturnType<typeof report>) => {
        value.mode = "candidate-diagnostic";
      },
      (value: ReturnType<typeof report>) => {
        value.attempts.pop();
      },
      (value: ReturnType<typeof report>) => {
        value.attempts[0]!.sample.durationMs = 1_000;
      },
      (value: ReturnType<typeof report>) => {
        value.attempts[0]!.sample.cleanupFailure = "leaked child";
      },
      (value: ReturnType<typeof report>) => {
        value.attempts[0]!.sample.exitCode = 1;
      },
      (value: ReturnType<typeof report>) => {
        value.identity.artifacts = [];
      },
      (value: ReturnType<typeof report>) => {
        value.identity.inspectorOverride = "present";
      },
    ]) {
      const value = report(set);
      mutate(value);
      expect(() => validateCreationReport(value, entry, set)).toThrow();
    }
  }
  const restart = report("restart");
  restart.preparationAttempt.sample.durationMs = 1_000;
  expect(() => validateCreationReport(restart, entry, "restart")).toThrow();
});

test("a rejected report's reason names the failed check and the values compared", () => {
  const reason = (value: unknown) => {
    try {
      validateCreationReport(value, entry, "fresh");
    } catch (error) {
      return failureReason(error);
    }
    return "accepted";
  };
  // The CI failure of agent, fullstack and tasks: fresh projects after the first exited early.
  const exited = report("fresh", true);
  exited.readiness!.passed = false;
  exited.attempts[1]!.sample.outcome = "child-exited";
  exited.attempts[1]!.sample.exitCode = 1;
  expect(reason(exited)).toBe(
    "fresh readiness verdict (run 2: child-exited, exit code 1): expected true, got false",
  );
  const stale = report("fresh", true);
  stale.fixture.version = "0.0.0";
  expect(reason(stale)).toMatch(
    /^check at release-create-evidence\.ts:\d+: expected "9\.9\.9", got "0\.0\.0"$/u,
  );
  expect(failureReason(new Error("docker pull failed (1)\nmore"))).toBe("docker pull failed (1)");
});

for (const failure of ["none", "performance", "measurement", "report", "final-check"] as const) {
  test(`certification preserves owned bytes when failure is ${failure}`, async () => {
    const fixture = await mkdtemp(join(tmpdir(), "relkit-certification-test-"));
    const sourcePath = join(fixture, "packages/create-relkit/src/create-capabilities-recorded.ts");
    const source = await readFile(
      join(root, "packages/create-relkit/src/create-capabilities-recorded.ts"),
      "utf8",
    );
    const restartPath = join(fixture, "test-results/evidence", entry.restartEvidence);
    const summaryPath = join(fixture, "docs/evidence/create-capabilities/9.9.9.md");
    try {
      await mkdir(dirname(sourcePath), { recursive: true });
      await writeFile(sourcePath, source);
      const templateRoot = join(fixture, "templates/default/v1/minimal");
      await mkdir(templateRoot, { recursive: true });
      const fixtureEntry = { ...entry, templateDigest: await templateDigest(templateRoot) };
      await mkdir(dirname(restartPath), { recursive: true });
      await writeFile(restartPath, "previous report bytes\n");
      const calls: string[][] = [];
      const run = async (args: string[]) => {
        calls.push(args);
        const set = args[args.indexOf("--set") + 1];
        if (args.includes("--set")) {
          expect(args).toContain("20");
          expect(await readFile(sourcePath, "utf8")).toContain('release: "9.9.9"');
          if (failure === "measurement") throw new Error("measurement failed");
          expect(args.includes("--readiness-only")).toBe(failure !== "performance");
          const value = report(set as "fresh" | "restart", failure !== "performance");
          if (failure === "performance") {
            value.attempts[0]!.sample.durationMs = 1_000;
            value.summary.passed = false;
          }
          if (failure === "report" && set === "restart") value.attempts.pop();
          await writeFile(args[args.indexOf("--output") + 1]!, JSON.stringify(value));
        } else if (failure === "final-check" && args[0] === "test")
          throw new Error("packaged gate failed");
      };
      if (failure === "none") {
        // No measurement jobs' results: the table keeps the minimal entry, with a warning each.
        const results = join(fixture, "test-results/creation-capability");
        // One functional Node run of the versioned bytes; start was not run.
        await mkdir(join(results, "minimal"), { recursive: true });
        await writeFile(
          join(results, "minimal", "node-24.json"),
          JSON.stringify({
            protocol: "relkit.node-creation-result",
            version: 1,
            release: "9.9.9",
            template: "minimal",
            manager: "npm",
            node: "24.11.0",
            templateDigest: fixtureEntry.templateDigest,
            steps: [
              { name: "create", outcome: "passed" },
              { name: "start and health", outcome: "not run", reason: "needs Redis" },
            ],
            passed: true,
          }),
        );
        const assembly = {
          ...(await assembleCapabilities(fixture, fixtureEntry, results, (template) => ({
            ...fixtureEntry.identity,
            template: `default/v1/${template}`,
          }))),
          node: await assembleNodeCapabilities(fixture, results, "9.9.9"),
        };
        const warnings: unknown[] = [];
        const logs: unknown[] = [];
        const [warn, log] = [console.warn, console.log];
        console.warn = (message: unknown) => warnings.push(message);
        console.log = (message: unknown) => logs.push(message);
        try {
          // A rehearsal expects no measurements: what is missing is one plain line, not warnings.
          await certifyCreation(fixture, fixtureEntry, run, "readiness", assembly);
        } finally {
          [console.warn, console.log] = [warn, log];
        }
        expect(warnings).toEqual([]);
        expect(logs).toContain(
          "No creation measurements were provided for 13 template runs; the table records the default template and any provided measurement.",
        );
        const rendered = await readFile(sourcePath, "utf8");
        expect(rendered.match(/release: "/gu)).toHaveLength(2);
        expect(rendered).toContain(
          'smokeEvidence: "create-capabilities/9.9.9/node-24/minimal.json"',
        );
        expect(rendered).toContain('steps: ["create"]');
        expect(
          await Bun.file(
            join(fixture, "test-results/evidence/create-capabilities/9.9.9/node-24/minimal.json"),
          ).exists(),
        ).toBe(true);
        expect(await readFile(summaryPath, "utf8")).toContain("A template is tested on Node when");
        expect(await readFile(summaryPath, "utf8")).toContain(
          "- `tasks`: not measured: no result.json",
        );
        expect(calls).toHaveLength(5);
        expect(JSON.parse(await readFile(restartPath, "utf8")).fixture.version).toBe("9.9.9");
        expect(await readFile(summaryPath, "utf8")).toContain(
          "# create-relkit 9.9.9 creation evidence",
        );
      } else {
        await expect(
          certifyCreation(
            fixture,
            fixtureEntry,
            run,
            failure === "performance" ? "performance" : "readiness",
          ),
        ).rejects.toThrow();
        expect(await readFile(sourcePath, "utf8")).toBe(source);
        expect(await readFile(restartPath, "utf8")).toBe("previous report bytes\n");
        expect(
          await Bun.file(join(fixture, "test-results/evidence", entry.freshEvidence)).exists(),
        ).toBe(false);
        expect(await Bun.file(summaryPath).exists()).toBe(false);
      }
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  });
}
