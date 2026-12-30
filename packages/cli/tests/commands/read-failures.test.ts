/** What `graph`, `env` and `doctor` say when a file they read is missing, broken or not theirs to read. */
import { expect, test } from "bun:test";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { doctorProject } from "../../src/commands/doctor.js";
import { runCli } from "../../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const GRAPH = ".relkit/generated/application.graph.json";

/** Root ignores the permission bits these tests take away. */
const cannotDeny = process.platform === "win32" || process.getuid?.() === 0;

async function command(root: string, args: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runCli([...args, "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
  });

  return { code, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}

const project = () => copyProject("tests/compiler/fixtures/valid-minimal");

async function withGraph(root: string, text: string): Promise<string> {
  const path = join(root, GRAPH);
  await mkdir(join(root, ".relkit/generated"), { recursive: true });
  await writeFile(path, text);

  return path;
}

test("a wrong --hash is a mistake in the command line", async () => {
  // It is one whether or not there is a graph to compare it with.
  const { code, stderr } = await command(await project(), ["graph", "check", "--hash", "nope"]);

  expect(stderr).toContain("RELKIT_GRAPH_HASH_INVALID");
  expect(code).toBe(2);
});

test("a graph that is not JSON says what is wrong with it", async () => {
  const root = await project();
  await withGraph(root, "{ broken");
  const { code, stdout } = await command(root, ["graph", "print", "--json"]);
  const failure = JSON.parse(stdout).error;

  expect(code).toBe(1);
  expect(failure.code).toBe("RELKIT_GRAPH_INVALID");
  expect(failure.message).toContain(`${GRAPH}`);
  expect(failure.causes).toHaveLength(1);
});

test.skipIf(cannotDeny)("a graph that may not be read is not called invalid", async () => {
  const root = await project();
  const path = await withGraph(root, "{}");
  await chmod(path, 0o000);
  const { code, stderr } = await command(root, ["graph", "print"]);

  expect(code).toBe(1);
  expect(stderr).toContain("RELKIT_FILE_ACCESS");
  expect(stderr).not.toContain("RELKIT_GRAPH_INVALID");
});

test("env tells a contract that throws from one that is missing", async () => {
  const root = await project();
  const contract = join(root, "src/platform/env.ts");
  const missing = await command(root, ["env", "list"]);
  expect(missing.stderr).toContain("RELKIT_ENV_NOT_FOUND");

  await mkdir(join(root, "src/platform"), { recursive: true });
  await writeFile(contract, 'export const ready = true;\nthrow new Error("no region");\n');
  const { code, stdout } = await command(root, ["env", "list", "--json"]);
  const failure = JSON.parse(stdout).error;

  expect(code).toBe(1);
  expect(failure.code).toBe("RELKIT_ENV_FAILED");
  expect(failure.causes[0]).toMatchObject({
    message: expect.stringContaining("no region"),
    where: { file: "src/platform/env.ts", line: 2 },
  });
});

test("env check says how to set each variable it misses, and keeps values out", async () => {
  const root = await project();
  await mkdir(join(root, "src/platform"), { recursive: true });
  await writeFile(
    join(root, "src/platform/env.ts"),
    'import { defineEnv, env } from "relkit/config";\nexport default defineEnv({ READ_FAILURES_KEY: env.secret().requiredIn("development") });\n',
  );
  const { code, stdout } = await command(root, ["env", "check", "--environment", "development"]);

  expect(code).toBe(1);
  expect(stdout).toContain("READ_FAILURES_KEY is not set");
  expect(stdout).toContain("RELKIT_ENVIRONMENT_INVALID");
  expect(stdout).toContain("Set READ_FAILURES_KEY in the environment");

  const json = await command(root, ["env", "check", "--json", "--environment", "development"]);
  expect(JSON.parse(json.stdout).diagnostics).toEqual([
    expect.objectContaining({ code: "RELKIT_ENVIRONMENT_INVALID" }),
  ]);
});

/** The checks of `relkit doctor --json`, by name. */
async function doctor(root: string, args: readonly string[] = ["--no-ports"]) {
  const { stdout } = await command(root, ["doctor", "--json", ...args]);
  const { checks } = JSON.parse(stdout) as { checks: { name: string }[] };

  return new Map(checks.map((check) => [check.name, check]));
}

test("doctor names a broken package.json and goes on with its other checks", async () => {
  const root = await project();
  await writeFile(join(root, "package.json"), "{ broken");
  const checks = await doctor(root);

  expect(checks.get("packages")).toMatchObject({
    ok: false,
    message: "package.json could not be read.",
    error: { code: "RELKIT_PROJECT_MANIFEST_INVALID" },
  });
  expect([...checks.keys()]).toContain("lockfile");
}, 60_000);

test("doctor says which setting is wrong, and what a config that throws threw", async () => {
  const root = await project();
  const config = join(root, "relkit.config.ts");
  await writeFile(config, 'export const early = 1;\nthrow new Error("no config today");\n');
  const checks = await doctor(root);

  expect(checks.get("config")).toMatchObject({
    ok: false,
    error: {
      message: expect.stringContaining("no config today"),
      where: { file: "relkit.config.ts", line: 2 },
    },
  });

  await rm(config);
  expect((await doctor(root)).get("config")).toMatchObject({
    ok: false,
    message: "relkit.config.ts was not found.",
  });
}, 60_000);

test("doctor names the port another program uses", async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  try {
    const checks = await doctor(await project(), ["--port", String(port)]);

    expect(checks.get("ports")).toMatchObject({
      ok: false,
      error: {
        code: "RELKIT_PORT_IN_USE",
        message: `Port ${port} on 127.0.0.1 is already in use.`,
      },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}, 60_000);

test("a doctor check that cannot run is a failed check, and the others still run", async () => {
  const { checks, ok } = await doctorProject({
    projectRoot: await project(),
    skipPorts: true,
    commandRunner: () => {
      throw Object.assign(new Error("spawn bun ENOENT"), { code: "ENOENT", syscall: "spawn bun" });
    },
  });
  const lockfile = checks.find((check) => check.name === "lockfile");

  expect(ok).toBe(false);
  expect(checks.length).toBeGreaterThan(5);
  expect(lockfile).toMatchObject({ ok: false, message: "The check could not run." });
  expect(lockfile?.failure?.message).toContain("bun");
});

test.skipIf(cannotDeny)("a cache that was cleared in part says that this is safe", async () => {
  const root = await project();
  const held = join(root, ".relkit/cache/held");
  await mkdir(held, { recursive: true });
  await writeFile(join(held, "entry"), "");
  await chmod(held, 0o500);
  try {
    const { code, stderr } = await command(root, ["cache", "clear"]);

    expect(code).toBe(1);
    expect(stderr).toContain("RELKIT_FILE_ACCESS");
    expect(stderr).toContain("Part of .relkit/cache may be gone. That is safe");
  } finally {
    await chmod(held, 0o700);
  }
});
