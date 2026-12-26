/** Verifies doctor compares independent package versions without requiring public metadata exports. */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer, Logger } from "effect";
import { generatorFileSystemLive } from "create-relkit";
import cliManifest from "../../packages/cli/package.json" with { type: "json" };
import {
  versionChecks,
  versionChecksEffect,
} from "../../packages/cli/src/commands/doctor-compat.js";
import { CliDoctorToolchain } from "../../packages/cli/src/commands/doctor-toolchain.service.js";
import { fileSystemLayer } from "../../packages/cli/src/services/filesystem.service.js";

/** A project's Bun pin and the Bun its CLI runs on. */
interface BunCase {
  readonly packageManager: string;
  readonly running: string;
}

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function fixture(packages: Readonly<Record<string, unknown>>) {
  const root = await mkdtemp(join(tmpdir(), "relkit-doctor-versions-"));
  roots.push(root);
  for (const [name, version] of Object.entries(packages)) {
    const directory = join(root, "node_modules", name);
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, "package.json"),
      JSON.stringify({ name, version, exports: {} }),
    );
  }
  return root;
}

async function check(root: string, dependencies: Readonly<Record<string, string>>) {
  return (await versionChecks({ dependencies }, root)).find(
    (result) => result.name === "relkit-packages",
  );
}

test("doctor accepts independently versioned packages with closed metadata exports", async () => {
  const root = await fixture({ relkit: "0.7.9", "@relkit/cli": "0.7.10" });
  expect(await check(root, { relkit: "0.7.9", "@relkit/cli": "^0.7.10" })).toMatchObject({
    ok: true,
  });
});

test("doctor rejects a wrong installed version even when declarations match each other", async () => {
  const root = await fixture({ relkit: "0.7.8", "@relkit/cli": "0.7.9" });
  expect(await check(root, { relkit: "0.7.9", "@relkit/cli": "0.7.9" })).toMatchObject({
    ok: false,
  });
});

test("doctor validates the lightweight creator's real package identity", async () => {
  const root = await fixture({ "create-relkit": "0.7.10" });
  expect(await check(root, { "create-relkit": "0.7.11" })).toMatchObject({ ok: false });
  expect(await check(root, { "create-relkit": "^0.7.10" })).toMatchObject({ ok: true });
});

test("doctor rejects missing packages and malformed installed versions", async () => {
  const root = await fixture({ relkit: 7 });
  expect(await check(root, { relkit: "0.7.9" })).toMatchObject({ ok: false });
  expect(await check(root, { "@relkit/missing": "0.7.9" })).toMatchObject({ ok: false });
});

test("doctor resolves hoisted packages from the project and preserves local links", async () => {
  const root = await fixture({ relkit: "0.7.9", relkit: "0.7.10" });
  const project = join(root, "apps", "api");
  await mkdir(project, { recursive: true });
  expect(await check(project, { relkit: "~0.7.9", relkit: "0.7.10" })).toMatchObject({
    ok: true,
  });
  expect(await check(project, { relkit: "0.7.10", relkit: "0.7.9" })).toMatchObject({
    ok: false,
  });
  expect(
    await check(project, { relkit: "workspace:*", "@relkit/cli": "link:@relkit/cli" }),
  ).toMatchObject({ ok: true });
});

test("doctor validates independently resolved catalog pins", async () => {
  const root = await fixture({ relkit: "0.7.9", "@relkit/cli": "0.7.10" });
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      workspaces: { catalog: { relkit: "0.7.9", "@relkit/cli": "0.7.10" } },
    }),
  );
  expect(await check(root, { relkit: "catalog:", "@relkit/cli": "catalog:" })).toMatchObject({
    ok: true,
  });
});

test("doctor does not hide a broken nearer installation behind a valid hoisted one", async () => {
  const root = await fixture({ relkit: "0.7.9" });
  const project = join(root, "apps", "api");
  const directory = join(project, "node_modules", "relkit");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "package.json"), "broken JSON");
  expect(await check(project, { relkit: "0.7.9" })).toMatchObject({ ok: false });
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({ name: "@relkit/other", version: "0.7.9" }),
  );
  expect(await check(project, { relkit: "0.7.9" })).toMatchObject({ ok: false });
});

/** Checks a project with this `packageManager` as if the CLI ran on the `running` version of Bun. */
async function bunCheck({ packageManager, running }: BunCase) {
  const root = await fixture({});
  const toolchain = Layer.succeed(CliDoctorToolchain, {
    bunVersion: () => Effect.succeed(running),
    typeScriptPath: () => Effect.succeed(join(root, "package.json")),
    which: () => Effect.succeed(null),
    satisfies: (installed, range) => Effect.succeed(Bun.semver.satisfies(installed, range)),
  });
  const checks = await Effect.runPromise(
    versionChecksEffect({ packageManager, dependencies: {} }, root).pipe(
      Effect.provide(Layer.mergeAll(fileSystemLayer, generatorFileSystemLive, toolchain)),
      Effect.provide(Logger.layer([])),
    ),
  );
  return checks.find((result) => result.name === "bun");
}

test("doctor accepts every Bun that RelKit supports, whatever version the project pins", async () => {
  const lowest = cliManifest.engines.bun.replace(">=", "");
  expect(await bunCheck({ packageManager: "bun@99.0.0", running: lowest })).toEqual({
    name: "bun",
    ok: true,
    message: `Bun ${lowest} is compatible.`,
  });
});

test("doctor refuses a Bun below RelKit's range, even one the project pins", async () => {
  expect(await bunCheck({ packageManager: "bun@1.0.0", running: "1.0.0" })).toEqual({
    name: "bun",
    ok: false,
    message: `Bun 1.0.0 does not satisfy ${cliManifest.engines.bun}.`,
  });
});
