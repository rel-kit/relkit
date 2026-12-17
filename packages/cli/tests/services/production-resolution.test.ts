/** Verifies production bundling resolves its actual installed consumer context. */
import { expect, it } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import { DependencySource } from "relkit/provider/dependencies";
import { bundleServerEffect } from "../../src/commands/build-support.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import { CliProcess } from "../../src/services/process.service.js";
import { CliFileSystem } from "../../src/services/filesystem.service.js";
import { linkRuntimeModules } from "../../src/services/runtime-module-links.js";
import { filesystemTestLayer } from "./test-layers.js";
import { cliAdapterError } from "../../src/cli-errors.js";

it.effect("ordinary and prepared builds resolve modules from the consuming project", () =>
  Effect.gen(function* () {
    for (const inventory of [undefined, "bun.inputs.json"] as const) {
      const links: string[][] = [];
      // The `bun build` subprocess path, whichever runtime runs the test.
      yield* bundleServerEffect(
        "/stage/server",
        "/consumer",
        false,
        inventory,
        [],
        "bun",
        "bun",
      ).pipe(
        Effect.provide(
          Layer.mergeAll(
            cleanupLayer,
            Layer.succeed(DependencySource, {
              manager: () => Effect.succeed("bun"),
              resolve: (name, from) =>
                Effect.succeed({ name, version: "1.0.0", root: `${from}/node_modules/${name}` }),
              satisfies: () => true,
            }),
            filesystemTestLayer({
              mkdir: () => Effect.void,
              symlink: (target, path) =>
                Effect.sync(() => {
                  links.push([target, path]);
                }),
              // A link is made beside its path and renamed over it.
              rename: (from, to) =>
                Effect.sync(() => {
                  for (const link of links) if (link[1] === from) link[1] = to;
                }),
              stat: (path) =>
                Effect.fail(cliAdapterError("test.stat", new Error(`${path} is missing.`))),
              remove: () => Effect.void,
            }),
            Layer.succeed(
              CliProcess,
              CliProcess.of({
                run: (input) =>
                  Effect.sync(() => {
                    expect(input.cwd).toBe("/consumer");
                    expect(input.args).toContain("--external=relkit/runtime-hono/mcp");
                    expect(input.args).toContain("--external=relkit/runtime-hono/ag-ui");
                    expect(input.args).toContain("--external=relkit/runtime-hono/scalar");
                    // The email engine is an optional peer, loaded at runtime only by an app with an email.
                    for (const name of ["react", "react/*", "react-dom/*", "react-email"])
                      expect(input.args).toContain(`--external=${name}`);
                    return { exitCode: 0, stdout: "", stderr: "" };
                  }),
              }),
            ),
          ),
        ),
      );
      expect(links).toContainEqual([
        "/consumer/node_modules/relkit",
        "/stage/server/node_modules/relkit",
      ]);
      expect(links.every(([target]) => target?.startsWith("/consumer/node_modules/"))).toBe(true);
      expect(links.some(([target]) => /langchain/.test(target ?? ""))).toBe(false);
    }
  }),
);

it.effect("rejects a missing selected runtime owner before writing any links", () =>
  Effect.gen(function* () {
    const writes: string[] = [];
    const result = yield* Effect.exit(
      CliFileSystem.use((files) =>
        linkRuntimeModules(
          files,
          DependencySource.of({
            manager: () => Effect.succeed("pnpm"),
            resolve: () => Effect.succeed(null),
            satisfies: () => true,
          }),
          "/stage/server",
          "/consumer",
          ["relkit"],
        ),
      ).pipe(
        Effect.provide(
          filesystemTestLayer({
            mkdir: (path) =>
              Effect.sync(() => {
                writes.push(path);
              }),
            symlink: (_target, path) =>
              Effect.sync(() => {
                writes.push(path);
              }),
          }),
        ),
      ),
    );
    expect(Exit.isFailure(result)).toBe(true);
    expect(writes).toEqual([]);
  }),
);
