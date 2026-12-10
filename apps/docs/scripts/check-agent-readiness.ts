/**
 * Runs the afdocs agent-readiness checker against the built docs site and fails on a regression
 * from the P0-10 scorecard (`data/afdocs-baseline.json`; rule in `lib/agent-readiness.ts`).
 *
 * Run after `bun run build`. The script serves `dist` with `blume preview` on a local port and
 * points afdocs at it, with `--canonical-origin` so links to https://relkit.dev count as local.
 * Nothing in the site is contacted. `bun x afdocs@<version>` does fetch the pinned checker from the
 * npm registry, as P0-10 did.
 *
 *   bun run check:agent-readiness              serve dist and check it
 *   bun run check:agent-readiness --url <url>  check a site that is already served (for example a preview deployment)
 *   bun run check:agent-readiness --port <n>   serve dist on another port (default 3098)
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  compareToBaseline,
  type AfdocsBaseline,
  type AfdocsReport,
} from "../lib/agent-readiness.js";

const root = resolve(import.meta.dir, "..");
const baseline = (await Bun.file(
  resolve(root, "data/afdocs-baseline.json"),
).json()) as AfdocsBaseline & {
  source: { afdocsVersion: string };
};
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
};

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const serve = async (port: number): Promise<{ url: string; stop: () => void }> => {
  if (!existsSync(resolve(root, "dist/llms.txt"))) {
    throw new Error("apps/docs/dist is missing. Run `bun run build` in apps/docs first.");
  }
  const preview = Bun.spawn(
    ["bun", "x", "blume", "preview", "--host=127.0.0.1", `--port=${port}`],
    {
      cwd: root,
      stdout: "ignore",
      stderr: "ignore",
    },
  );
  const url = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ready = await fetch(`${url}/llms.txt`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) return { url, stop: () => preview.kill() };
    await wait(500);
  }
  preview.kill();
  throw new Error(`blume preview did not answer on ${url} within 30 seconds.`);
};

const given = option("--url");
const site =
  given === undefined
    ? await serve(Number(option("--port") ?? 3098))
    : { url: given, stop: () => {} };
try {
  const run = Bun.spawn(
    [
      "bun",
      "x",
      `afdocs@${baseline.source.afdocsVersion}`,
      "check",
      site.url,
      "--canonical-origin",
      "https://relkit.dev",
      "--sampling",
      "deterministic",
      "--format",
      "json",
      "--score",
      "-q",
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
  ]);
  await run.exited;
  let report: AfdocsReport;
  try {
    report = JSON.parse(stdout) as AfdocsReport;
  } catch {
    throw new Error(`afdocs printed no JSON report.\n${stderr.trim()}`);
  }
  const { regressions, notes } = compareToBaseline(report, baseline);
  for (const note of notes) console.log(`  ${note}`);
  if (regressions.length > 0) {
    console.error(
      `\nAgent readiness regressed from the P0-10 baseline in ${regressions.length} way(s):`,
    );
    for (const regression of regressions) console.error(`  - ${regression}`);
    process.exit(1);
  }
  console.log(
    `\nAgent readiness holds: score ${report.scoring.overall}, no check worse than the P0-10 baseline.`,
  );
} finally {
  site.stop();
}
