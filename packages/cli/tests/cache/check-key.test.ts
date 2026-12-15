/**
 * The key a stored check is found by. The input digest covers file contents, not file times: a
 * touch keeps it, a change of the same size and time changes it, and so does adding or removing a
 * source, editing `tsconfig.json`, `package.json` or the lockfile, or another mode. The recorded
 * environment compares values by digest. The build identity stamps a package linked from outside
 * the package store, so rebuilding it changes the key, and ignores an installed package's times.
 * A lookup under another identity, or of a truncated payload, is a miss that removes the entry.
 */
import { rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { CliCache } from "../../src/cache/cache.service.js";
import { lookupCheckEffect } from "../../src/cache/check-cache.js";
import { environmentDigest } from "../../src/cache/check-environment.js";
import { checkIdentityEffect } from "../../src/cache/check-identity.js";
import { checkInputsEffect } from "../../src/cache/check-inputs.js";
import { fileSystemLayer } from "../../src/services/filesystem.service.js";
import { sampleCheck } from "./cache-fixtures.js";
import { cleanProjects, project, write } from "./key-project.js";

afterEach(cleanProjects);

const inputs = (projectRoot: string, mode = "development") =>
  checkInputsEffect({ projectRoot, mode }).pipe(
    Effect.map(({ digest }) => digest),
    Effect.provide(fileSystemLayer),
  );
const identity = (projectRoot: string) =>
  checkIdentityEffect(projectRoot).pipe(Effect.map(({ digest }) => digest));

describe("the input digest", () => {
  it.effect("ignores a touch and sees a change that keeps the size and time", () =>
    Effect.gen(function* () {
      const { root } = project();
      const file = join(root, "src/hello/service.ts");
      const before = yield* inputs(root);
      const later = new Date(Date.now() + 60_000);
      utimesSync(file, later, later);
      expect(yield* inputs(root)).toBe(before);
      const { atime, mtime } = statSync(file);
      writeFileSync(file, "export const hello = 2;\n");
      utimesSync(file, atime, mtime);
      expect(yield* inputs(root)).not.toBe(before);
    }),
  );

  it.effect("changes when a source is added or deleted", () =>
    Effect.gen(function* () {
      const { root } = project();
      const before = yield* inputs(root);
      write(join(root, "src/hello/other.ts"), "export {};\n");
      const added = yield* inputs(root);
      expect(added).not.toBe(before);
      rmSync(join(root, "src/hello/other.ts"));
      expect(yield* inputs(root)).toBe(before);
      rmSync(join(root, "src/hello/service.ts"));
      expect(yield* inputs(root)).not.toBe(before);
    }),
  );

  for (const file of ["tsconfig.json", "package.json", "bun.lock"]) {
    it.effect(`changes when ${file} changes`, () =>
      Effect.gen(function* () {
        const { root } = project();
        const before = yield* inputs(root);
        write(join(root, file), '{"changed":true}\n');
        expect(yield* inputs(root)).not.toBe(before);
      }),
    );
  }

  it.effect("changes with the mode", () =>
    Effect.gen(function* () {
      const { root } = project();
      expect(yield* inputs(root, "production")).not.toBe(yield* inputs(root, "development"));
    }),
  );
});

describe("the environment digest", () => {
  it("changes with a recorded variable's value and whether it is set", () => {
    const names = ["RELKIT_CACHE_TEST_A", "RELKIT_CACHE_TEST_B"];
    const digest = (env: Readonly<Record<string, string>>) => environmentDigest(names, env);
    const before = digest({ RELKIT_CACHE_TEST_A: "one" });
    expect(digest({ RELKIT_CACHE_TEST_A: "one", OTHER: "x" })).toBe(before);
    expect(digest({ RELKIT_CACHE_TEST_A: "two" })).not.toBe(before);
    expect(digest({ RELKIT_CACHE_TEST_A: "one", RELKIT_CACHE_TEST_B: "" })).not.toBe(before);
    expect(before).not.toContain("one");
  });
});

describe("the build identity", () => {
  it.effect("changes when a linked package is rebuilt", () =>
    Effect.gen(function* () {
      const { base, root } = project();
      const before = yield* checkIdentityEffect(root);
      expect(before.linked).toBe(1);
      const later = new Date(Date.now() + 60_000);
      write(join(base, "linked/dist/index.js"), "export const rebuilt = true;\n");
      utimesSync(join(base, "linked/dist/index.js"), later, later);
      expect(yield* identity(root)).not.toBe(before.digest);
    }),
  );

  it.effect("does not depend on an installed package's file times", () =>
    Effect.gen(function* () {
      const { root } = project();
      const before = yield* identity(root);
      const later = new Date(Date.now() + 60_000);
      utimesSync(join(root, "node_modules/installed/index.js"), later, later);
      expect(yield* identity(root)).toBe(before);
    }),
  );
});

describe("a lookup", () => {
  const layer = Layer.effect(CliCache, CliCache.make).pipe(Layer.provideMerge(fileSystemLayer));
  const request = (projectRoot: string) => ({ projectRoot, mode: "development" as const });

  it.effect("under another build identity is a miss that removes the entry", () =>
    Effect.gen(function* () {
      const { root } = project();
      const cache = yield* CliCache;
      const first = yield* lookupCheckEffect(request(root));
      const entry = { ...first.key, environment: { names: [], digest: environmentDigest([]) } };
      yield* cache.store({ ...request(root), entry, check: sampleCheck(root) });
      expect((yield* lookupCheckEffect(request(root))).outcome.kind).toBe("hit");
      yield* cache.store({
        ...request(root),
        entry: { ...entry, identity: "another build" },
        check: sampleCheck(root),
      });
      expect((yield* lookupCheckEffect(request(root))).outcome).toMatchObject({ kind: "miss" });
      expect(Option.isNone(yield* cache.entry(request(root)))).toBe(true);
    }).pipe(Effect.provide(layer)),
  );

  it.effect("of a truncated payload is a damaged miss that removes the entry", () =>
    Effect.gen(function* () {
      const { root } = project();
      const cache = yield* CliCache;
      const first = yield* lookupCheckEffect(request(root));
      const entry = { ...first.key, environment: { names: [], digest: environmentDigest([]) } };
      yield* cache.store({ ...request(root), entry, check: sampleCheck(root) });
      const stored = Option.getOrThrow(yield* cache.entry(request(root)));
      writeFileSync(join(root, ".relkit/cache/results", `${stored.payload}.json`), "{");
      expect((yield* lookupCheckEffect(request(root))).outcome).toEqual({
        kind: "miss",
        files: first.key.files,
        damaged: true,
      });
      expect(Option.isNone(yield* cache.entry(request(root)))).toBe(true);
    }).pipe(Effect.provide(layer)),
  );
});
