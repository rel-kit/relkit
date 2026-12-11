import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { format, resolveConfig } from "prettier";
import {
  renderCapabilitySource,
  templateDigest,
  validateCreationReport,
} from "./release-create-evidence.js";
import { CREATION_SUMMARIES, EVIDENCE_REPORTS, creationSummary } from "./release-evidence.js";
import {
  assembleCapabilities,
  leftOutNotices,
  type CapabilityAssembly,
} from "./create-capability-assembly.js";
import { assembleNodeCapabilities } from "./create-capability-node.js";
import { NO_NODE_RUNS } from "./create-capability-node-summary.js";
import type { CreateCapabilityEvidence } from "create-relkit";

type Run = (args: string[]) => Promise<void>;

/**
 * Measures the versioned candidate before retaining its allow-list and evidence summary.
 * Full reports go to the ignored `test-results/evidence` directory for CI to upload.
 * A provisional identity is needed to exercise the packed public creation gate;
 * every failed measurement or validation restores the original owned bytes.
 * Other templates come from `assembly`: their checked reports are retained beside the default
 * template's, and a template it left out is named in the summary, never failing certification.
 */
export async function certifyCreation(
  root: string,
  entry: CreateCapabilityEvidence,
  run: Run,
  policy: "readiness" | "performance" = "readiness",
  assembly: CapabilityAssembly = { entries: [entry], accepted: [], omitted: [] },
): Promise<void> {
  const sourcePath = join(root, "packages/create-relkit/src/create-capabilities-recorded.ts");
  const source = await readFile(sourcePath, "utf8");
  const temporary = await mkdtemp(
    join(process.env.RUNNER_TEMP ?? tmpdir(), "relkit-create-certification-"),
  );
  const previous = new Map<string, string | undefined>([[sourcePath, source]]);
  const retain = async (target: string, bytes: string) => {
    previous.set(
      target,
      await readFile(target, "utf8").catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
        return undefined;
      }),
    );
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  };
  const reports: Record<string, unknown> = {};
  let passed = false;
  try {
    const config = await resolveConfig(sourcePath);
    const node = assembly.node ?? NO_NODE_RUNS;
    const rendered = renderCapabilitySource(source, assembly.entries, node.entries);
    const candidate = await format(rendered, {
      ...config,
      parser: "typescript",
    });
    await writeFile(sourcePath, candidate);
    await run([
      "x",
      "turbo",
      "run",
      "build",
      "--filter=./packages/*",
      "--filter=./integrations/*",
      "--filter=./integrations/packages/*",
    ]);
    for (const set of ["fresh", "restart"] as const) {
      const output = join(temporary, `${set}.json`);
      await run([
        "scripts/benchmark-packed-dev.ts",
        "--set",
        set,
        "--runs",
        "20",
        "--cleanup",
        ...(policy === "readiness" ? ["--readiness-only"] : []),
        "--output",
        output,
      ]);
      const report = await readFile(output, "utf8");
      const parsed = JSON.parse(report);
      assert.equal(parsed.version, policy === "readiness" ? 2 : 1);
      validateCreationReport(parsed, entry, set);
      if (policy === "readiness" && !parsed.summary.passed) {
        const message = `${set}: functional readiness passed; one-second performance target failed. See retained samples and host identity.`;
        console.warn(process.env.GITHUB_ACTIONS === "true" ? `::warning::${message}` : message);
      }
      reports[set] = parsed;
      await retain(join(root, EVIDENCE_REPORTS, entry[`${set}Evidence`]), report);
    }
    for (const item of assembly.accepted) {
      await retain(join(root, EVIDENCE_REPORTS, item.entry.freshEvidence), item.fresh);
      await retain(join(root, EVIDENCE_REPORTS, item.entry.restartEvidence), item.restart);
    }
    for (const item of node.accepted)
      await retain(join(root, EVIDENCE_REPORTS, item.entry.smokeEvidence), item.report);
    const leftOut = [
      ...assembly.omitted,
      ...node.omitted.map((item) => ({
        ...item,
        template: `${item.template} on Node ${item.node}`,
      })),
    ];
    const notices = leftOutNotices(leftOut, process.env.RELKIT_CREATE_MEASUREMENTS === "expected");
    for (const message of notices.warnings)
      console.warn(process.env.GITHUB_ACTIONS === "true" ? `::warning::${message}` : message);
    if (notices.log !== undefined) console.log(notices.log);
    const summary = creationSummary(
      entry.identity.release,
      { fresh: reports.fresh, restart: reports.restart },
      process.env.GITHUB_ACTIONS === "true"
        ? undefined
        : "a local run's `test-results/evidence` only; `bun scripts/certify-create.ts` measures them again",
      {
        accepted: assembly.accepted.map((item) => ({
          template: item.entry.template,
          fresh: JSON.parse(item.fresh),
          restart: JSON.parse(item.restart),
        })),
        omitted: assembly.omitted,
        node,
      },
    );
    await retain(
      join(root, CREATION_SUMMARIES, `${entry.identity.release}.md`),
      await format(summary, { ...config, parser: "markdown" }),
    );
    await run(["test", "tests/unit/release-check.test.ts"]);
    await run([
      "x",
      "--bun",
      "vitest",
      "run",
      "--config",
      "packages/create-relkit/vitest.config.ts",
      "packages/create-relkit/tests/create-capabilities.effect.test.ts",
    ]);
    for (const recorded of [...assembly.entries, ...node.entries])
      assert.equal(
        await templateDigest(join(root, "templates/default/v1", recorded.template)),
        recorded.templateDigest,
        `Template bytes of ${recorded.template} changed during certification`,
      );
    passed = true;
  } finally {
    if (!passed)
      for (const [path, bytes] of previous)
        if (bytes === undefined) await rm(path, { force: true });
        else await writeFile(path, bytes);
    if (passed && policy === "readiness") await rm(temporary, { recursive: true, force: true });
    else
      console.error(
        `${passed ? "Performance" : "Failed"} certification reports retained at ${temporary}`,
      );
  }
}

async function main(): Promise<void> {
  assert.equal(
    process.env.RELKIT_INSPECTOR_ROOT,
    undefined,
    "Certification forbids a contributor inspector source override",
  );
  const root = resolve(import.meta.dir, "..");
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  assert.equal(
    `bun@${Bun.version}`,
    manifest.packageManager,
    "Certification requires the repository's pinned Bun version",
  );
  const run = async (args: string[]) => {
    const child = Bun.spawn([process.execPath, ...args], {
      cwd: root,
      stdout: "inherit",
      stderr: "inherit",
    });
    const code = await child.exited;
    if (code !== 0)
      throw new Error(`Creation certification command failed (${code}): bun ${args.join(" ")}`);
  };
  await run(["x", "turbo", "run", "build", "--filter=create-relkit..."]);
  const { CREATE_CAPABILITY_TABLE, currentCreateCapabilityIdentity } =
    await import("create-relkit");
  // Versioning measures the default template itself; it blocks the release when it fails.
  const previous = CREATE_CAPABILITY_TABLE.entries.find(
    (item) => item.template === "minimal" && item.examples,
  );
  assert.ok(previous, "The creation table has no entry for the default minimal template");
  const identity = currentCreateCapabilityIdentity();
  const entry: CreateCapabilityEvidence = {
    ...previous,
    identity,
    templateDigest: await templateDigest(join(root, "templates/default/v1/minimal")),
    freshEvidence: `create-capabilities/${identity.release}/fresh.json`,
    restartEvidence: `create-capabilities/${identity.release}/restart.json`,
  };
  // The measurement jobs' results, when the workflow downloaded them; see create-capability-table.ts.
  const results = join(root, "test-results", "creation-capability");
  const assembly = {
    ...(await assembleCapabilities(root, entry, results, currentCreateCapabilityIdentity)),
    node: await assembleNodeCapabilities(root, results, identity.release),
  };
  await certifyCreation(
    root,
    entry,
    run,
    process.argv.includes("--performance") ? "performance" : "readiness",
    assembly,
  );
}

if (import.meta.main) await main();
