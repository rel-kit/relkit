/** A run of `relkit docker` that stops half-way says which files it wrote. */
import { expect, it } from "@effect/vitest";
import { Cause, Effect, Exit, Layer } from "effect";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runDockerEffect } from "../src/commands/docker.js";
import type { CliCommandContext } from "../src/main-support.js";
import { cliAdapterError } from "../src/cli-errors.js";
import { CliFileSystem, fileSystemLayer } from "../src/services/filesystem.service.js";

const project = (config?: string) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const root = mkdtempSync(join(tmpdir(), "relkit-docker-partial-"));
      writeFileSync(join(root, "package.json"), '{ "name": "my-app" }\n');
      writeFileSync(join(root, "bun.lock"), "{}\n");
      if (config !== undefined) {
        writeFileSync(join(root, "relkit.config.ts"), config);
      }

      return root;
    }),
    (root) => Effect.sync(() => rmSync(root, { recursive: true, force: true })),
  );

/** Runs the command and returns the failure it ends with. */
const failureOfRun = (root: string, layer = fileSystemLayer) =>
  Effect.gen(function* () {
    const context = { cwd: root, reporter: { output: () => undefined } };
    const exit = yield* Effect.exit(
      runDockerEffect(["--project-root", root], context as unknown as CliCommandContext).pipe(
        Effect.provide(layer),
      ),
    );

    return Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined;
  });

it.live("names the files written before a failed write", () =>
  Effect.gen(function* () {
    const root = yield* project();
    // Reading the link finds nothing, and writing through it fails.
    symlinkSync(join(root, "missing", "file"), join(root, ".dockerignore"));

    expect(yield* failureOfRun(root)).toMatchObject({
      code: "RELKIT_FILE_MISSING",
      failure: { outcome: "Written before that: Dockerfile. Nothing else was changed." },
    });
  }),
);

it.live("names a file that a full disk may have cut short", () =>
  Effect.gen(function* () {
    const root = yield* project();
    const full = Object.assign(new Error("no space left on device"), {
      code: "ENOSPC",
      syscall: "write",
    });
    const layer = Layer.effect(
      CliFileSystem,
      Effect.map(CliFileSystem, (files) => ({
        ...files,
        writeText: (path: string, text: string) =>
          path.endsWith(".dockerignore")
            ? Effect.fail(cliAdapterError("filesystem.write", full))
            : files.writeText(path, text),
      })),
    ).pipe(Layer.provide(fileSystemLayer));

    expect(yield* failureOfRun(root, layer)).toMatchObject({
      failure: {
        outcome:
          "Written before that: Dockerfile. .dockerignore may be cut short; restore it before you run the command again.",
      },
    });
  }),
);

it.live("fails when it cannot read the stores of the config, after the Docker files", () =>
  Effect.gen(function* () {
    const root = yield* project("export default makeApp();\n");

    expect(yield* failureOfRun(root)).toMatchObject({
      code: "RELKIT_DOCKER_CONFIG_UNREADABLE",
      failure: {
        where: { file: "relkit.config.ts" },
        outcome: "Written before that: Dockerfile, .dockerignore. Nothing else was changed.",
      },
    });
  }),
);

it.live("does not take a config that cannot be read for an absent one", () =>
  Effect.gen(function* () {
    const root = yield* project();
    mkdirSync(join(root, "relkit.config.ts"));

    expect(yield* failureOfRun(root)).toMatchObject({ code: "RELKIT_FILE_KIND" });
  }),
);
