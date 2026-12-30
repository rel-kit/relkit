/** What a built server logs when it does not start or stop: one JSON line with the coded failure. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleWithEsbuild } from "../../src/commands/build-bundle-esbuild.js";
import { buildProject } from "../../src/commands/build.js";
import { builtServerCommand } from "../../src/runtime/index.js";
import { runStart } from "../../src/commands/start.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const CONFIG = (env: string, more: string) =>
  `import { defineApp, defineEnv, env as envFactory } from "relkit";\n\nconst env = defineEnv({ ${env} });\nexport default defineApp({ id: "minimal-app", env, ${more} });\n`;

/** Builds the smallest application with another configuration. */
async function built(runtime: "bun" | "node", env: string, more = "") {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "relkit.config.ts"), CONFIG(env, more));
  const result = await buildProject({ projectRoot: root, runtime });
  expect(result.ok, JSON.stringify(result)).toBe(true);

  return root;
}

/** Runs the build as a container does, without `relkit start`. */
async function run(
  root: string,
  runtime: "bun" | "node",
  environment: Record<string, string>,
  entry = ".relkit/build/server/index.js",
) {
  const child = Bun.spawn(builtServerCommand(runtime, join(root, entry)), {
    cwd: root,
    env: { ...process.env, NODE_ENV: "production", RELKIT_ENV: "production", ...environment },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const records = stdout
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));

  return { code, stderr, records };
}

const THROWS = 'server: { onStart: () => { throw new Error("no luck password=hunter22"); } }';

for (const runtime of ["bun", "node"] as const) {
  test(`an uncoded error of a ${runtime} server is one JSON line, without a stack`, async () => {
    const root = await built(runtime, "", THROWS);

    const { code, stderr, records } = await run(root, runtime, { PORT: "0" });

    expect(code).toBe(1);
    expect(stderr).toBe("");
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      level: "error",
      message: "Application startup failed",
      fields: { code: "RELKIT_APP_START_FAILED", failure: { code: "RELKIT_APP_START_FAILED" } },
    });
    expect(records[0].fields.failure.where).toBeUndefined();
    expect(JSON.stringify(records)).not.toContain("hunter22");
  }, 60_000);
}

test("an error tracker of the application still receives the error that stopped the start", async () => {
  const root = await built(
    "bun",
    "",
    'server: { onStart: () => { process.on("uncaughtException", (error) => { console.error("tracked " + error.message); process.exit(3); }); throw new Error("no luck"); } }',
  );

  const { code, stderr, records } = await run(root, "bun", { PORT: "0" });

  expect(code).toBe(3);
  expect(stderr).toContain("tracked no luck");
  expect(records).toHaveLength(1);
}, 60_000);

test("a missing variable is named under relkit start, not as a value", async () => {
  const root = await built("bun", "API_KEY: envFactory.string()");

  await expect(
    runStart({ projectRoot: root, port: 0, healthTimeoutMs: 3_000 }),
  ).rejects.toMatchObject({
    code: "RELKIT_START_NOT_READY",
    failure: {
      causes: [
        {
          code: "RELKIT_ENVIRONMENT_INVALID",
          message: "The environment of the application is not valid: API_KEY is not set.",
        },
      ],
    },
  });
}, 60_000);

test("Node prints the error of a minified server whole into a pipe", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relkit-long-line-"));
  const filler = Array.from({ length: 6_000 }, (_, index) => `globalThis.a${index} = ${index};`);
  await writeFile(
    join(directory, "index.ts"),
    `if (process.env.BOOM === "1") throw new Error("no luck");\n${filler.join("\n")}\n`,
  );
  await bundleWithEsbuild({
    directory,
    root: directory,
    development: false,
    external: [],
    runtime: "node",
  });

  const { stderr } = await run(directory, "node", { BOOM: "1" }, "index.js");
  await rm(directory, { recursive: true, force: true });

  expect(stderr).toContain("Error: no luck");
});
