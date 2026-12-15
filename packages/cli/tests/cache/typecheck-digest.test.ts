/**
 * What the type-check digest hashes (design D10). The generated directory counts as it is on
 * disk, the artifacts a check publishes included, since the compiler type-checks against those
 * files; its dot entries and the configuration wrapper do not. The build output and the stage
 * directories a build fills do not count.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Option } from "effect";
import { typecheckDigestEffect } from "../../src/cache/typecheck-digest.js";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/**
 * Creates a project with a source file, a generated directory and a custom build output.
 * @returns The project root.
 */
async function project(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-typecheck-digest-"));
  roots.push(root);
  await writeFile(join(root, "tsconfig.json"), "{}\n");
  await mkdir(join(root, "src"));
  await writeFile(join(root, "src/a.ts"), "export const a = 1;\n");
  await mkdir(join(root, ".relkit/generated"), { recursive: true });
  await writeFile(join(root, ".relkit/generated/client.ts"), "export const client = 1;\n");
  await mkdir(join(root, "dist"));
  await writeFile(join(root, "dist/server.js"), "export {};\n");
  return root;
}

/**
 * Computes the digest of a project as a build into `dist` would.
 * @param root - Project root.
 * @returns The digest.
 */
async function digest(root: string): Promise<string> {
  const computed = await Effect.runPromise(
    typecheckDigestEffect({
      projectRoot: root,
      mode: "production",
      identity: "check-key",
      sources: "sources",
      generatedDirectory: join(root, ".relkit/generated"),
      buildDirectory: join(root, "dist"),
    }),
  );
  return Option.getOrThrow(computed);
}

test("a published artifact changed on disk changes the digest", async () => {
  const root = await project();
  const before = await digest(root);
  await writeFile(join(root, ".relkit/generated/client.ts"), "export const client = 2;\n");
  expect(await digest(root)).not.toBe(before);
});

test("the build output, build stages, generated dot entries and the wrapper do not count", async () => {
  const root = await project();
  const before = await digest(root);
  await writeFile(join(root, "dist/server.js"), "export const changed = 1;\n");
  await mkdir(join(root, ".relkit-build-abc"));
  await writeFile(join(root, ".relkit-build-abc/server.js"), "export {};\n");
  await mkdir(join(root, ".relkit/generated/.dev-abc"));
  await writeFile(join(root, ".relkit/generated/.dev-abc/x.ts"), "export {};\n");
  await writeFile(join(root, ".relkit/generated/tsconfig.check.json"), "{}\n");
  expect(await digest(root)).toBe(before);
});
