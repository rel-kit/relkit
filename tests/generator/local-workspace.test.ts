/** Preserves local CLI creation, additions and doctor contracts; failed fixtures remain retained. */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { versionChecks } from "../../packages/cli/src/commands/doctor-compat.js";
import { useWorkspaceDependencies } from "../../packages/cli/src/local.js";
import appManifest from "../../packages/app/package.json" with { type: "json" };
import cliManifest from "../../packages/cli/package.json" with { type: "json" };
import { generateProject, normalizeCreateOptions } from "../../packages/create-relkit/src/index.ts";
import { runScaffoldTerminal } from "../../scripts/scaffold-smoke-terminal.ts";

const roots: string[] = [];
const successful = new Set<string>();

test("local create installs workspace links after the final confirmation", async () => {
  const parent = await mkdtemp(join(tmpdir(), "relkit-local-create-terminal-"));
  roots.push(parent);
  const result = await runScaffoldTerminal(
    [
      join(import.meta.dir, "../../packages/cli/src/local.ts"),
      "create",
      "app",
      "--directory",
      join(parent, "app"),
      "--template",
      "minimal",
      "--cloud",
      "none",
      "--deploy",
      "none",
      "--no-git",
      "--examples",
    ],
    parent,
    [["Create this project?", "\r"]],
  );
  expect(result.code, result.output).toBe(0);
  expect(result.output).not.toContain("Add an artifact before finishing?");
  expect(result.output).not.toContain("Project name");
  expect(result.output).not.toContain("App format");
  expect(result.output).not.toContain("Starter template");
  expect(result.output).not.toContain("Destination");
  expect(result.output).not.toContain("Initialize a Git repository?");
  expect(result.output).not.toContain("Planned project");
  expect(await Bun.file(join(parent, "app/package.json")).exists()).toBe(true);
  const manifest = await Bun.file(join(parent, "app/package.json")).json();
  expect(manifest.dependencies["relkit"]).toBe("link:relkit");
  const graph = Bun.file(join(parent, "app/.relkit/generated/application.graph.json"));
  expect(await graph.exists()).toBe(true);
  successful.add(parent);
}, 600_000);

afterEach(async () => {
  for (const root of roots.splice(0)) {
    if (successful.delete(root)) await rm(root, { recursive: true, force: true });
    else console.error(`Failed local workspace fixture retained: ${root}`);
  }
});

test("local create preserves unrelated dependency versions when linking RelKit packages", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-local-workspace-"));
  roots.push(root);
  await writeFile(
    join(root, "package.json"),
    `${JSON.stringify({
      dependencies: { "@relkit/app": appManifest.version, hono: "4.11.7" },
      devDependencies: { "@relkit/cli": cliManifest.version, typescript: "5.9.3" },
    })}\n`,
  );

  const names = await useWorkspaceDependencies(root);
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));

  expect(names).toContain("@relkit/app");
  expect(names).toContain("@relkit/cli");
  // The deprecated @relkit/app re-exports relkit, so linking it links relkit too.
  expect(names).toContain("relkit");
  expect(manifest.dependencies).toEqual({ "@relkit/app": "link:@relkit/app", hono: "4.11.7" });
  expect(manifest.devDependencies).toMatchObject({
    "@relkit/cli": "link:@relkit/cli",
    relkit: "link:relkit",
    typescript: "5.9.3",
  });
  successful.add(root);
});

test("doctor accepts local RelKit package links", async () => {
  const checks = await versionChecks(
    {
      packageManager: `bun@${Bun.version}`,
      dependencies: { "@relkit/app": "link:@relkit/app", relkit: "link:relkit" },
      devDependencies: { "@relkit/cli": "link:@relkit/cli", typescript: "5.9.3" },
    },
    process.cwd(),
  );

  expect(checks.find((check) => check.name === "relkit-packages")?.ok).toBe(true);
});

test("local add installs workspace integration exports for a full service bundle", async () => {
  const parent = await mkdtemp(join(tmpdir(), "relkit-local-full-"));
  roots.push(parent);
  const project = join(parent, "app");
  await generateProject(
    normalizeCreateOptions(["app", "--directory", project, "--no-install", "--no-git"]),
    { commandRunner: async () => ({ exitCode: 0 }) },
  );
  const executable = join(import.meta.dir, "../../packages/cli/src/local.ts");
  const child = Bun.spawn(
    [process.execPath, executable, "--json", "add", "service", "orders", "--full"],
    {
      cwd: project,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect(stderr).toBe("");
  const output = JSON.parse(stdout);
  expect(output).toMatchObject({ ok: true, verification: { status: "passed" } });
  expect(code).toBe(0);
  const manifest = JSON.parse(await readFile(join(project, "package.json"), "utf8"));
  expect(manifest.dependencies["@relkit/postgres"]).toBe("link:@relkit/postgres");
  expect(manifest.dependencies["@relkit/redis"]).toBe("link:@relkit/redis");
  expect(manifest.dependencies["@relkit/s3"]).toBe("link:@relkit/s3");
  expect(output.warnings).not.toContainEqual(expect.objectContaining({ code: "docker-required" }));
  successful.add(parent);
}, 60_000);

test("local launcher exposes the shared add API for events and routes", async () => {
  const external = await mkdtemp(join(tmpdir(), "relkit-local-add-"));
  roots.push(external);
  const executable = join(import.meta.dir, "../../packages/cli/src/local.ts");
  for (const kind of ["event", "route"]) {
    const child = Bun.spawn([process.execPath, executable, "--json", "add", kind], {
      cwd: external,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(stderr).toBe("");
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({
      ok: false,
      error: { code: "RELKIT_ADD_INVALID_PROJECT" },
    });
  }
  successful.add(external);
});
