/**
 * What the key reaches beyond `src` and the configuration, and the environment it records. A
 * file outside `src` that a `src` module imports is an input, whether the import is relative, a
 * `tsconfig` path alias or a `package.json#imports` entry; an import of a folder resolves to its
 * index file. A linked `relkit` with a `build-id` is still stamped, so a `tsc -b` rebuild that
 * leaves `build-id` alone changes the key; a linked package whose `files` holds a glob is
 * stamped whole. A `paths` alias resolves against a `baseUrl` the chain inherits, and a `.js`,
 * `.mjs` or `.cjs` specifier names its TypeScript source. A configuration that names `Bun.env`
 * is keyed on every variable, enumerating `process.env` keys the set of names, both without the
 * variables a forked child is given, and overlapping recordings put `process.env` back.
 */
import { utimesSync } from "node:fs";
import { join } from "node:path";
import { symlinkSync } from "node:fs";
import { afterEach, describe, expect, it } from "@effect/vitest";
import { Deferred, Effect, Fiber } from "effect";
import {
  CheckEnvironmentReads,
  ENVIRONMENT_KEYS,
  environmentDigest,
  recordEnvironmentReads,
  WHOLE_ENVIRONMENT,
} from "../../src/cache/check-environment.js";
import { cleanProjects, identity, inputs, project, write } from "./key-project.js";

afterEach(cleanProjects);

/** Sets a file's times one minute ahead, as a rebuild does. */
function rebuilt(path: string, text: string): void {
  write(path, text);
  const later = new Date(Date.now() + 60_000);
  utimesSync(path, later, later);
}

describe("a file outside src", () => {
  const cases = [
    { name: "a relative import", specifier: "../../shared/money.js", setup: () => undefined },
    {
      name: "a tsconfig path alias",
      specifier: "@shared/money",
      setup: (root: string) =>
        write(
          join(root, "tsconfig.json"),
          '{\n  // aliases\n  "compilerOptions": { "paths": { "@shared/*": ["./shared/*"] }, },\n}\n',
        ),
    },
    {
      name: "a package.json#imports entry",
      specifier: "#shared/money",
      setup: (root: string) =>
        write(
          join(root, "package.json"),
          JSON.stringify({ imports: { "#shared/*": { default: "./shared/*.ts" } } }),
        ),
    },
  ];
  for (const { name, specifier, setup } of cases)
    it.effect(`is an input when src reaches it through ${name}`, () =>
      Effect.gen(function* () {
        const { root } = project();
        setup(root);
        write(join(root, "shared/money.ts"), "export const cents = 100;\n");
        write(
          join(root, "src/hello/service.ts"),
          `import { cents } from "${specifier}";\nexport const hello = cents;\n`,
        );
        const before = yield* inputs(root);
        write(join(root, "shared/money.ts"), "export const cents = 10;\n");
        expect((yield* inputs(root)).digest).not.toBe(before.digest);
      }),
    );

  it.effect("is an input through a paths alias resolved against an inherited baseUrl", () =>
    Effect.gen(function* () {
      const { root } = project();
      write(join(root, "config/base.json"), '{ "compilerOptions": { "baseUrl": "." } }\n');
      write(
        join(root, "tsconfig.json"),
        '{ "extends": "./config/base.json", "compilerOptions": { "paths": { "@lib/*": ["../shared/*"] } } }\n',
      );
      write(join(root, "shared/money.ts"), "export const cents = 100;\n");
      write(join(root, "src/hello/service.ts"), 'export { cents } from "@lib/money";\n');
      const before = yield* inputs(root);
      write(join(root, "shared/money.ts"), "export const cents = 10;\n");
      expect((yield* inputs(root)).digest).not.toBe(before.digest);
    }),
  );

  for (const [specifier, file] of [
    ["../../shared/view.js", "shared/view.tsx"],
    ["../../shared/esm.mjs", "shared/esm.mts"],
    ["../../shared/common.cjs", "shared/common.cts"],
    ["../../widgets", "widgets/index.tsx"],
    ["../../modules", "modules/index.mts"],
  ] as const)
    it.effect(`is an input when ${specifier} names ${file}`, () =>
      Effect.gen(function* () {
        const { root } = project();
        write(join(root, file), "export const value = 1;\n");
        write(join(root, "src/hello/service.ts"), `export { value } from "${specifier}";\n`);
        const before = yield* inputs(root);
        write(join(root, file), "export const value = 2;\n");
        expect((yield* inputs(root)).digest).not.toBe(before.digest);
      }),
    );

  it.effect("imported as a folder resolves to its index file", () =>
    Effect.gen(function* () {
      const { root } = project();
      write(join(root, "lib/index.ts"), "export const lib = 1;\n");
      write(join(root, "src/hello/service.ts"), 'export { lib } from "../../lib";\n');
      const before = yield* inputs(root);
      write(join(root, "lib/index.ts"), "export const lib = 2;\n");
      expect((yield* inputs(root)).digest).not.toBe(before.digest);
    }),
  );
});

describe("the build identity", () => {
  it.effect("stamps a linked relkit whose dist was rebuilt without a new build-id", () =>
    Effect.gen(function* () {
      const { base, root } = project();
      write(join(base, "relkit/package.json"), '{"name":"relkit","version":"1.0.0"}\n');
      write(join(base, "relkit/dist/build-id"), "abc\n");
      write(join(base, "relkit/dist/index.js"), "export {};\n");
      symlinkSync(join(base, "relkit"), join(root, "node_modules/relkit"), "dir");
      const before = yield* identity(root);
      rebuilt(join(base, "relkit/dist/index.js"), "export const rebuilt = true;\n");
      expect(yield* identity(root)).not.toBe(before);
    }),
  );

  it.effect("stamps a linked package whole when its files field holds a glob", () =>
    Effect.gen(function* () {
      const { base, root } = project();
      write(join(base, "linked/package.json"), '{"name":"linked","files":["dist/**/*.js"]}\n');
      const before = yield* identity(root);
      rebuilt(join(base, "linked/dist/index.js"), "export const rebuilt = true;\n");
      expect(yield* identity(root)).not.toBe(before);
    }),
  );
});

describe("the environment", () => {
  it.effect("is keyed whole when the configuration names Bun.env", () =>
    Effect.gen(function* () {
      const { root } = project();
      expect((yield* inputs(root)).wholeEnvironment).toBe(false);
      write(join(root, "relkit.config.ts"), 'import "./env.js";\nexport default {};\n');
      write(join(root, "env.ts"), "export const port = Bun.env.PORT;\n");
      expect((yield* inputs(root)).wholeEnvironment).toBe(true);
      const names = [WHOLE_ENVIRONMENT];
      expect(environmentDigest(names, { A: "1" })).not.toBe(environmentDigest(names, { A: "2" }));
      expect(environmentDigest(names, { A: "1" })).not.toBe(
        environmentDigest(names, { A: "1", B: "" }),
      );
    }),
  );

  it("leaves the variables a forked child gets out of the whole-environment entries", () => {
    const parent = { A: "1", PATH: "/bin" };
    const child = {
      ...parent,
      RELKIT_TIMINGS_ORIGIN: "12:34",
      RELKIT_CHECK_STAGE: "prepare",
      NODE_CHANNEL_FD: "3",
      NODE_CHANNEL_SERIALIZATION_MODE: "json",
    };
    for (const marker of [ENVIRONMENT_KEYS, WHOLE_ENVIRONMENT])
      expect(environmentDigest([marker], child)).toBe(environmentDigest([marker], parent));
  });

  it.effect("records an enumeration of process.env as the set of names", () =>
    Effect.gen(function* () {
      const reads = new Set<string>();
      yield* recordEnvironmentReads(Effect.sync(() => Object.keys(process.env))).pipe(
        Effect.provideService(CheckEnvironmentReads, reads),
      );
      expect([...reads]).toContain(ENVIRONMENT_KEYS);
      const names = [ENVIRONMENT_KEYS];
      expect(environmentDigest(names, { A: "1" })).toBe(environmentDigest(names, { A: "2" }));
      expect(environmentDigest(names, { A: "1" })).not.toBe(
        environmentDigest(names, { A: "1", B: "1" }),
      );
    }),
  );

  it.effect("puts process.env back when the first of two overlapping recordings ends first", () =>
    Effect.gen(function* () {
      const original = process.env;
      const second = new Set<string>();
      /** A recording that holds until released. */
      const held = (reads: Set<string>) =>
        Effect.gen(function* () {
          const started = yield* Deferred.make<void>();
          const release = yield* Deferred.make<void>();
          const fiber = yield* Effect.forkChild(
            recordEnvironmentReads(
              Deferred.succeed(started, undefined).pipe(
                Effect.andThen(Deferred.await(release)),
                Effect.andThen(Effect.sync(() => process.env.RELKIT_OVERLAP_TEST)),
              ),
            ).pipe(Effect.provideService(CheckEnvironmentReads, reads)),
          );
          yield* Deferred.await(started);

          return Deferred.succeed(release, undefined).pipe(Effect.andThen(Fiber.join(fiber)));
        });
      const endFirst = yield* held(new Set());
      const endSecond = yield* held(second);
      yield* endFirst;
      expect(process.env).not.toBe(original);
      yield* endSecond;
      expect(process.env).toBe(original);
      expect([...second]).toContain("RELKIT_OVERLAP_TEST");
    }),
  );
});
