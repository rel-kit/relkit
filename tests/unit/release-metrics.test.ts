/** Checks that the release workflow builds the metrics report and attaches it before publishing, and that the weekly run no longer runs on a release. */
import { afterAll, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
const scratch = await mkdtemp(join(tmpdir(), "relkit-release-metrics-"));
afterAll(() => rm(scratch, { recursive: true, force: true }));

async function workflow(name: string): Promise<any> {
  return Bun.YAML.parse(await readFile(resolve(root, ".github/workflows", name), "utf8"));
}

async function run(command: string[], env: Record<string, string> = {}) {
  const child = Bun.spawn(command, {
    cwd: root,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, code };
}

async function releaseDirectory(): Promise<string> {
  const directory = await mkdtemp(join(scratch, "npm-release-"));
  for (const name of [
    "relkit-1.0.0.tgz",
    "relkit-cli-1.0.0.tgz",
    "SHA256SUMS",
    "SHA512SUMS",
    "manifest.json",
    "RELEASE_NOTES.md",
    "evidence-1.0.0.tar.gz",
    "evidence-1.0.0.tar.gz.sha256",
  ])
    await writeFile(join(directory, name), "");
  return directory;
}

test("the attach list holds the archives, checksums, notes, evidence and the metrics report", async () => {
  const release = await releaseDirectory();
  const metrics = await mkdtemp(join(scratch, "metrics-"));
  await writeFile(join(metrics, "metrics.json"), "{}");
  const listed = await run(["bash", "scripts/release-assets.sh", release, metrics]);
  expect(listed.code).toBe(0);
  expect(listed.stdout.trim().split("\n")).toEqual([
    join(release, "relkit-1.0.0.tgz"),
    join(release, "relkit-cli-1.0.0.tgz"),
    join(release, "SHA256SUMS"),
    join(release, "SHA512SUMS"),
    join(release, "manifest.json"),
    join(release, "RELEASE_NOTES.md"),
    join(release, "evidence-1.0.0.tar.gz"),
    join(release, "evidence-1.0.0.tar.gz.sha256"),
    join(metrics, "metrics.json"),
  ]);
  const recovered = await run(["bash", "scripts/release-assets.sh", release]);
  expect(recovered.code).toBe(0);
  expect(recovered.stdout).not.toContain("metrics.json");
  const empty = await mkdtemp(join(scratch, "no-metrics-"));
  const missing = await run(["bash", "scripts/release-assets.sh", release, empty]);
  expect(missing.code).not.toBe(0);
  expect(missing.stderr).toContain("Missing the release metrics report");
});

test("the release workflow builds the report from the verifying CI run and attaches it", async () => {
  const release = await workflow("ci.yml");
  const job = release.jobs["metrics-report"];
  expect(job.if).toBe("needs.select-release-mode.outputs.mode == 'publish'");
  const steps: { run?: string; env?: Record<string, string>; with?: Record<string, string> }[] =
    job.steps;
  const download = steps.find((step) => step.run?.includes("download-inputs.sh"));
  expect(download?.env?.CI_RUN_ID).toBe("${{ needs.select-release-mode.outputs.ci_run_id }}");
  expect(steps.some((step) => step.run?.includes("bun scripts/metrics.ts --inputs"))).toBe(true);
  const publish = release.jobs.publish;
  expect(publish.needs).toContain("metrics-report");
  expect(publish.if).toContain("needs.metrics-report.result == 'success'");
  const upload = publish.steps.find(
    (step: { name?: string }) => step.name === "Publish the immutable GitHub release",
  );
  expect(upload.run).toContain(
    'list="$(bash scripts/release-assets.sh npm-release release-metrics)"',
  );
  expect(upload.run).toContain('gh release upload "$tag" "${assets[@]}" --clobber');
  // The report is attached before the draft becomes the published release.
  expect(upload.run.indexOf("gh release upload")).toBeLessThan(
    upload.run.indexOf("gh release edit"),
  );
});

test("the weekly metrics run no longer runs on a published release", async () => {
  const metrics = await workflow("metrics.yml");
  expect(Object.keys(metrics.on)).toEqual(["schedule", "workflow_dispatch"]);
  expect(JSON.stringify(metrics)).not.toContain("gh release upload");
});

test("the release run downloads the given CI run, the weekly run the latest main run", async () => {
  const bin = await mkdtemp(join(scratch, "bin-"));
  const log = join(bin, "gh.log");
  await writeFile(
    join(bin, "gh"),
    `#!/bin/sh\necho "gh $*" >> "${log}"\ncase "$2" in list) echo 900;; esac\n`,
  );
  await chmod(join(bin, "gh"), 0o755);
  const path = `${bin}:${process.env.PATH}`;
  const inputs = join(scratch, "inputs");
  await mkdir(inputs, { recursive: true });
  expect(
    (await run(["bash", "scripts/metrics/download-inputs.sh", inputs, "123"], { PATH: path })).code,
  ).toBe(0);
  const release = await readFile(log, "utf8");
  expect(release).toContain(`gh run download 123 --dir ${inputs} --pattern metrics-runtime-http-*`);
  expect(release).not.toContain("--workflow checks.yml");
  expect(release).toContain("gh run list --workflow creation-canary.yml --branch main");
  await rm(log);
  expect(
    (await run(["bash", "scripts/metrics/download-inputs.sh", inputs], { PATH: path })).code,
  ).toBe(0);
  const weekly = await readFile(log, "utf8");
  expect(weekly).toContain("gh run list --workflow checks.yml --branch main");
  expect(weekly).toContain(`gh run download 900 --dir ${inputs} --pattern metrics-runtime-http-*`);
});
