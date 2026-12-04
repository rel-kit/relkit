/**
 * `relkit docker` also writes the development services of the application's stores: `compose.yaml`
 * and the `.env.local` values, compared byte for byte with the snapshots under
 * `fixtures/docker-compose/<case>`. It writes nothing without stores, never changes a name
 * `.env.local` holds, prints what a hand-edited `compose.yaml` lacks, and writes the very files the
 * `agent`, `fullstack` and `tasks` templates ship. Set `RELKIT_UPDATE_SNAPSHOTS=1` to rewrite them.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runCli } from "../src/main.js";

const roots: string[] = [];
const snapshots = join(import.meta.dir, "fixtures", "docker-compose");
const templates = join(import.meta.dir, "../../../templates/default/v1");

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/**
 * Creates a Bun project whose config declares the given entries.
 * @param entries - Source of the `defineApp` properties after `env`.
 * @param files - Further files, such as an existing `.env.local`.
 * @returns The project root.
 */
async function project(entries: string, files: Readonly<Record<string, string>> = {}) {
  const root = await mkdtemp(join(tmpdir(), "relkit-compose-"));
  roots.push(root);
  const all = {
    "package.json": '{ "name": "my-app" }\n',
    "bun.lock": "{}\n",
    "relkit.config.ts": `import { defineApp, defineEnv } from "relkit/config";\n\nexport default defineApp({\n  env: defineEnv({}),\n${entries}});\n`,
    ...files,
  };
  for (const [path, content] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
}

/**
 * Runs `relkit docker` in JSON mode.
 * @param root - Project root.
 * @returns Exit code and output.
 */
async function docker(root: string, json = true) {
  const lines: string[] = [];
  const code = await runCli([...(json ? ["--json"] : []), "docker", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
  });
  return { code, output: lines.join("\n") };
}

const read = (root: string, path: string) => readFile(join(root, path), "utf8");

const cases = [
  ["postgres", "  database: { default: postgres() },\n"],
  ["redis", "  cache: { default: redis(), live: redis() },\n"],
  ["s3", "  storage: { default: s3() },\n"],
  [
    "all",
    '  database: { default: postgres() },\n  cache: { default: redis() },\n  storage: { receipts: s3(), default: s3(), "agent-workspace": s3() },\n',
  ],
] as const;

for (const [name, entries] of cases)
  test(`writes the ${name} services matching the snapshots`, async () => {
    const root = await project(entries);
    const result = await docker(root);
    expect(result.code, result.output).toBe(0);
    for (const [path, snapshotName] of [
      ["compose.yaml", "compose.yaml"],
      [".env.local", "env.local"],
    ] as const) {
      const written = await read(root, path);
      const snapshot = join(snapshots, name, snapshotName);
      if (process.env.RELKIT_UPDATE_SNAPSHOTS === "1") {
        await mkdir(dirname(snapshot), { recursive: true });
        await writeFile(snapshot, written);
      }
      expect(written).toBe(await readFile(snapshot, "utf8"));
    }
  });

test("a second storage entry gets its own bucket folder and <KEY>_S3_BUCKET", async () => {
  const compose = await readFile(join(snapshots, "all", "compose.yaml"), "utf8");
  expect(compose).toContain("mkdir -p /data/app /data/receipts /data/agent-workspace");
  const env = await readFile(join(snapshots, "all", "env.local"), "utf8");
  expect(env).toContain("S3_BUCKET=app\n");
  expect(env).toContain("RECEIPTS_S3_BUCKET=receipts\n");
  expect(env).toContain("AGENT_WORKSPACE_S3_BUCKET=agent-workspace\n");
});

test("writes no compose.yaml without a store a service provides", async () => {
  for (const entries of ["", "  database: { default: sqlite() },\n"]) {
    const root = await project(entries);
    expect((await docker(root)).code).toBe(0);
    expect(await Bun.file(join(root, "compose.yaml")).exists()).toBe(false);
    expect(await Bun.file(join(root, ".env.local")).exists()).toBe(false);
  }
});

test("never changes a name .env.local holds, and adds the missing ones", async () => {
  const root = await project(cases[3][1], {
    ".env.local": "REDIS_URL=redis://127.0.0.1:6380\nOTHER=1",
  });
  const result = await docker(root);
  expect(result.code).toBe(0);
  expect(result.output).toContain('"path":".env.local","status":"updated"');
  const env = await read(root, ".env.local");
  expect(env).toStartWith("REDIS_URL=redis://127.0.0.1:6380\nOTHER=1\n");
  expect(env).not.toContain("REDIS_URL=redis://127.0.0.1:6379");
  expect(env).toContain("DATABASE_URL=postgres://postgres:dev@127.0.0.1:5432/app\n");
  const again = await docker(root);
  expect(again.output).toContain('"path":".env.local","status":"unchanged"');
  expect(again.output).toContain('"path":"compose.yaml","status":"unchanged"');
});

test("leaves a differing compose.yaml as it is and prints the service and variables to add", async () => {
  const edited = `services:\n  redis:\n    image: redis:7\n    ports: ["127.0.0.1:6380:6379"]\n`;
  const root = await project(
    "  database: { default: postgres() },\n  cache: { default: redis() },\n",
    {
      "compose.yaml": edited,
    },
  );
  const result = await docker(root, false);
  expect(result.code, result.output).toBe(0);
  expect(await read(root, "compose.yaml")).toBe(edited);
  expect(result.output).toContain("kept      compose.yaml");
  expect(result.output).toContain("  db:\n    image: pgvector/pgvector:pg16@sha256:");
  expect(result.output).not.toContain("  redis:\n    image: redis:7.4.2");
  expect(result.output).toContain("  DATABASE_URL=postgres://postgres:dev@127.0.0.1:5432/app");
  // The file publishes the developer's own ports, so .env.local is not written.
  expect(await Bun.file(join(root, ".env.local")).exists()).toBe(false);
});

for (const template of ["agent", "fullstack", "tasks"])
  test(`writes the compose.yaml and .env.local the ${template} template ships`, async () => {
    const root = await project("", {
      "relkit.config.ts": await readFile(join(templates, template, "relkit.config.ts"), "utf8"),
    });
    expect((await docker(root)).code).toBe(0);
    expect(await read(root, "compose.yaml")).toBe(
      await readFile(join(templates, template, "compose.yaml"), "utf8"),
    );
    expect(await read(root, ".env.local")).toBe(
      await readFile(join(templates, template, "env.local"), "utf8"),
    );
  });
