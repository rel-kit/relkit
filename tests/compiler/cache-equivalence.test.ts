/**
 * The cache changes no result. Every fixture under `tests/compiler/fixtures` is checked three
 * ways: with an empty cache, with the cache that run filled, and with `--no-cache`. Before each
 * run the generated directory is removed, so every generated file is written by that run, from
 * the cache on a hit. The three runs report the same diagnostics, graph hash, activation
 * fingerprint and result, and leave the same generated files, byte for byte. A descriptor the
 * compiler cannot name gets a random `unbound.<uuid>` id on every evaluation, cached or not, so
 * those ids are compared as one placeholder; a graph that holds one hashes them, so its graph hash
 * and fingerprint differ between evaluations and are compared only for graphs without one.
 */
import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { readdir, readFile, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { Effect } from "effect";
import { checkProjectEffect } from "../../packages/cli/src/commands/check.ts";
import type { CheckCachePolicy } from "../../packages/cli/src/cache/check-cache.types.ts";
import { createRuntimeActivationFingerprint } from "../../packages/cli/src/compiler/activation-fingerprint.ts";
import { projectCapabilitiesLayer } from "../../packages/cli/src/services/project-capabilities.ts";
import { linkEmailEngine } from "../../packages/cli/tests/template-project.ts";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";

registerCommandCleanup();

const FIXTURES = readdirSync(join(import.meta.dir, "fixtures"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/** Replaces the random ids of unnamed descriptors, which differ between any two evaluations. */
const UNBOUND = /unbound\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gu;
const stable = (text: string) => text.replace(UNBOUND, "unbound.<id>");

/** Reads every file under a directory. */
async function snapshot(directory: string): Promise<Record<string, string>> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  const texts = await Promise.all(files.map(async (file) => stable(await readFile(file, "utf8"))));
  return Object.fromEntries(
    files.map((file, index) => [relative(directory, file), texts[index]!]).sort(),
  );
}

/** Checks the project once with a cache policy, from an empty generated directory. */
async function checked(root: string, cache: CheckCachePolicy) {
  const generated = join(root, ".relkit/generated");
  await rm(generated, { recursive: true, force: true });
  const { cache: outcome, ...checkedResult } = await Effect.runPromise(
    checkProjectEffect({ projectRoot: root, typecheck: false, cache }).pipe(
      Effect.provide(projectCapabilitiesLayer),
    ),
  );
  const raw = JSON.stringify(checkedResult);
  const parsed = JSON.parse(stable(raw)) as typeof checkedResult;
  // The graph hash covers the random ids; it is compared only where there are none.
  const random = UNBOUND.test(raw);
  UNBOUND.lastIndex = 0;
  const { graphHash: _graphHash, ...rest } = parsed;
  const result = random ? rest : parsed;
  const fingerprint =
    random || parsed.graphHash === undefined || !parsed.activatable
      ? undefined
      : createRuntimeActivationFingerprint({
          graphHash: parsed.graphHash,
          manifestSource: parsed.outputs.manifest,
          runtimeIntegrationsPlanSource: parsed.outputs.runtimeIntegrations,
          ...(parsed.outputs.jobsManifest === undefined
            ? {}
            : { jobsManifestSource: parsed.outputs.jobsManifest }),
        });
  return { outcome, result, fingerprint, files: await snapshot(generated) };
}

test("the fixtures cover what the comparison needs", () => {
  expect(FIXTURES.length).toBeGreaterThan(20);
  expect(FIXTURES.some((name) => name.startsWith("valid-"))).toBe(true);
  expect(FIXTURES.some((name) => name.startsWith("error-"))).toBe(true);
});

for (const fixture of FIXTURES) {
  test(`${fixture}: empty cache, full cache and --no-cache agree`, async () => {
    const root = await copyProject(`tests/compiler/fixtures/${fixture}`);
    await linkEmailEngine(root);
    const empty = await checked(root, "reuse");
    const full = await checked(root, "reuse");
    const uncached = await checked(root, "refresh");
    expect(empty.outcome?.kind).toBe("miss");
    expect(uncached.outcome?.kind).toBe("miss");
    // A check that ends with an error is not stored, so its second run is a miss as well.
    const failed = empty.result.diagnostics.some(({ severity }) => severity === "error");
    expect(full.outcome?.kind).toBe(failed ? "miss" : "hit");
    for (const other of [full, uncached]) {
      expect(other.result.diagnostics).toEqual(empty.result.diagnostics);
      expect(other.result.graphHash).toBe(empty.result.graphHash);
      expect(other.result.outputs).toEqual(empty.result.outputs);
      expect(other.fingerprint).toEqual(empty.fingerprint);
      expect(other.result).toEqual(empty.result);
      expect(Object.keys(other.files)).toEqual(Object.keys(empty.files));
      for (const [file, text] of Object.entries(empty.files)) expect(other.files[file]).toBe(text);
    }
  }, 120_000);
}
