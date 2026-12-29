/**
 * `relkit docker` writes the source `Dockerfile` and `.dockerignore`, compared byte for byte with
 * the committed snapshots under `fixtures/docker/<case>`, and refuses projects it cannot build: a
 * differing file without `--force`, no lockfile, more than one, a `yarn.lock`, a lockfile only in
 * a workspace root, and `--runtime bun` without `bun.lock`. It runs through the real CLI parser.
 * Set `RELKIT_UPDATE_SNAPSHOTS=1` to rewrite the snapshots after an intended change.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runCli } from "../src/main.js";

const roots: string[] = [];
const snapshots = join(import.meta.dir, "fixtures", "docker");

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/**
 * Runs the CLI in JSON mode.
 * @param args - CLI arguments after `--json`.
 * @param root - Working directory.
 * @returns Exit code and the joined output.
 */
async function cli(args: readonly string[], root: string) {
  const lines: string[] = [];
  const code = await runCli(["--json", ...args], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
  });
  return { code, output: lines.join("\n") };
}

/**
 * Creates a project directory holding the given files.
 * @param files - Relative path to content; `package.json` is added when absent.
 * @returns The project root.
 */
async function project(files: Readonly<Record<string, string>>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-docker-"));
  roots.push(root);
  const all = { "package.json": '{ "name": "my-app" }\n', ...files };
  for (const [path, content] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
}

const cases = [
  ["bun", { "bun.lock": "{}\n", "bunfig.toml": "", "patches/a.patch": "" }, []],
  ["bun-node", { "bun.lock": "{}\n" }, ["--runtime", "node"]],
  ["npm", { "package-lock.json": "{}\n", ".npmrc": "" }, []],
  [
    "pnpm",
    {
      "pnpm-lock.yaml": "",
      "pnpm-workspace.yaml": "",
      "package.json": '{ "name": "my-app", "packageManager": "pnpm@10.18.3+sha512.abc" }\n',
    },
    [],
  ],
  ["pnpm-pinned", { "pnpm-lock.yaml": "" }, []],
] as const;

for (const [name, files, args] of cases)
  test(`writes the ${name} files matching the snapshots`, async () => {
    const root = await project(files);
    const result = await cli(["docker", ...args, "--project-root", root], root);
    expect(result.code, result.output).toBe(0);
    for (const path of ["Dockerfile", ".dockerignore"]) {
      const written = await readFile(join(root, path), "utf8");
      const snapshot = join(snapshots, name, path);
      if (process.env.RELKIT_UPDATE_SNAPSHOTS === "1") {
        await mkdir(dirname(snapshot), { recursive: true });
        await writeFile(snapshot, written);
      }
      expect(written).toBe(await readFile(snapshot, "utf8"));
    }
    expect(result.output).toContain('"status":"created"');
  });

test("installs before it copies the source, without a proxy setting or a Bun image for npm", async () => {
  const npm = await readFile(join(snapshots, "npm", "Dockerfile"), "utf8");
  expect(npm).not.toContain("oven/bun");
  for (const dockerfile of [npm, await readFile(join(snapshots, "bun", "Dockerfile"), "utf8")]) {
    expect(dockerfile).not.toContain("RELKIT_TRUST_PROXY");
    for (const stage of dockerfile.split(/\n\n/u).slice(0, 2)) {
      const lines = stage.split("\n");
      const install = lines.findIndex((line) => line.startsWith("RUN "));
      const source = lines.indexOf("COPY . .");
      expect(install, stage).toBeGreaterThan(0);
      if (source !== -1) expect(source, stage).toBeGreaterThan(install);
    }
    expect(dockerfile).toContain("server/start.js");
  }
});

test("keeps identical files, refuses differing ones and replaces them with --force", async () => {
  const root = await project({ "bun.lock": "{}\n" });
  const command = ["docker", "--project-root", root];
  expect((await cli(command, root)).code).toBe(0);
  const again = await cli(command, root);
  expect(again.code).toBe(0);
  expect(again.output).toContain('"status":"unchanged"');

  await writeFile(join(root, "Dockerfile"), "FROM scratch\n");
  await rm(join(root, ".dockerignore"));
  const conflict = await cli(command, root);
  expect(conflict.code).not.toBe(0);
  expect(conflict.output).toContain("RELKIT_DOCKER_FILE_CONFLICT");
  expect(await readFile(join(root, "Dockerfile"), "utf8")).toBe("FROM scratch\n");
  // Nothing is written when any file conflicts.
  expect(await Bun.file(join(root, ".dockerignore")).exists()).toBe(false);

  const forced = await cli([...command, "--force"], root);
  expect(forced.code).toBe(0);
  expect(forced.output).toContain('"status":"replaced"');
  expect(await readFile(join(root, "Dockerfile"), "utf8")).toContain("relkit build --runtime bun");
});

test("refuses projects without exactly one supported lockfile beside package.json", async () => {
  const workspace = await project({ "bun.lock": "{}\n" });
  await mkdir(join(workspace, "apps", "api"), { recursive: true });
  await writeFile(join(workspace, "apps", "api", "package.json"), '{ "name": "api" }\n');
  const refusals = [
    [await project({}), [], "has no lockfile"],
    [await project({ "yarn.lock": "" }), [], "yarn.lock, which relkit docker does not support"],
    [await project({ "bun.lock": "", "package-lock.json": "" }), [], "more than one lockfile"],
    [
      await project({ "package-lock.json": "" }),
      ["--runtime", "bun"],
      "--runtime bun needs bun.lock",
    ],
    [join(workspace, "apps", "api"), [], "in a workspace root above it"],
  ] as const;
  for (const [root, args, message] of refusals) {
    const result = await cli(["docker", ...args, "--project-root", root], root);
    expect(result.code, result.output).not.toBe(0);
    expect(result.output).toContain("RELKIT_DOCKER_LOCKFILE_REQUIRED");
    expect(result.output).toContain(message);
    expect(await Bun.file(join(root, "Dockerfile")).exists()).toBe(false);
  }
});

test("a package.json that is there and cannot be read is not reported as missing", async () => {
  const root = await project({ "bun.lock": "{}\n" });
  await rm(join(root, "package.json"));
  await mkdir(join(root, "package.json"));

  const result = await cli(["docker", "--project-root", root], root);

  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_FILE_KIND");
  expect(result.output).not.toContain("No package.json");
});
