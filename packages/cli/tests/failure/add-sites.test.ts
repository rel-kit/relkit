/** `relkit add` outside its check: the disk, the rollback, the registry and the project itself. */
import { expect, it } from "@effect/vitest";
import { Effect, Fiber, Layer, Logger, Result } from "effect";
import { TestClock } from "effect/testing";
import { AddScaffoldError } from "create-relkit/add-types";
import { generatorCleanupFailures } from "create-relkit/generator-cleanup";
import { GeneratorIoError, publicFailure } from "create-relkit/generator-errors";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import type { GeneratorFileSystemService } from "create-relkit/generator-filesystem.types";
import { GeneratorProcess } from "create-relkit/generator-process";
import { failureOf } from "relkit/diagnostics/failure";
import { afterEach, vi } from "vitest";
import { cliAdapterError, cliOriginalError } from "../../src/cli-errors.js";
import { rollbackFailure, scaffoldFailure } from "../../src/scaffold-failure.js";
import {
  applyScaffoldPlanEffect,
  scaffoldTransactionLive,
} from "../../src/scaffolding/add-transaction.js";
import { layoutFailure } from "../../src/scaffolding/layout-failure.js";
import { fetchPdfcnBlockEffect } from "../../src/scaffolding/pdfcn-registry.js";
import {
  discoverProjectEffect,
  projectDiscoveryLive,
} from "../../src/scaffolding/project-discovery.js";
import { memoryFileSystem } from "../scaffolding/generator-services.fixture.js";
import { transactionPlan } from "../scaffolding/transaction-runner.fixture.js";

afterEach(() => vi.unstubAllGlobals());

const root = "/memory/app";
const plan = transactionPlan(root);

function native(code: string, path: string) {
  const cause = Object.assign(new Error(`${code}: failed`), { code, syscall: "write", path });
  return new GeneratorIoError({ operation: "write", cause, message: cause.message });
}

/** Applies the plan on a file system with some operations replaced, with a check that fails. */
const applied = Effect.fn("Test.applied")(function* (
  replaced: (service: GeneratorFileSystemService) => Partial<GeneratorFileSystemService>,
) {
  const fixture = yield* memoryFileSystem({ [`${root}/value.ts`]: "original" });
  const services = Layer.merge(
    Layer.succeed(GeneratorFileSystem, { ...fixture.service, ...replaced(fixture.service) }),
    Layer.succeed(GeneratorProcess, {
      run: () => Effect.succeed({ exitCode: 1, stdout: "bad check" }),
      which: () => Effect.succeed("relkit"),
    }),
  );
  const error = yield* Effect.flip(
    applyScaffoldPlanEffect(plan, { relkitExecutable: "relkit" }).pipe(
      Effect.provide(scaffoldTransactionLive),
      Effect.provide(services),
      Effect.provide(Logger.layer([])),
    ),
  );

  return publicFailure(error);
});

it.effect("a full disk keeps its own code, and the terminal says nothing was changed", () =>
  Effect.gen(function* () {
    let writes = 0;
    const error = yield* applied((service) => ({
      write: (path, content, options) =>
        path.includes("value.ts") && ++writes === 1
          ? Effect.fail(native("ENOSPC", path))
          : service.write(path, content, options),
    }));
    const failure = cliOriginalError(scaffoldFailure(cliAdapterError("add", error), plan.request));
    expect(failureOf(failure)).toMatchObject({
      code: "RELKIT_DISK_FULL",
      found: "ENOSPC",
      headline: expect.stringContaining("Could not add the"),
      outcome: "Nothing was changed.",
    });
  }),
);

it.effect("a rollback that fails names the files it left, and does not say nothing changed", () =>
  Effect.gen(function* () {
    let renames = 0;
    const error = yield* applied((service) => ({
      rename: (from, to) =>
        ++renames === 1 ? service.rename(from, to) : Effect.fail(native("EACCES", to)),
    }));
    expect(error).toBeInstanceOf(AddScaffoldError);
    const [left] = generatorCleanupFailures(error);
    expect(left).toMatchObject({ operation: "rollback", files: ["value.ts"] });

    const failure = failureOf(cliOriginalError(scaffoldFailure(cliAdapterError("add", error))));
    expect(failure?.outcome).toBe("Not every change could be undone.");
    expect(failureOf(rollbackFailure(left?.cause, left?.files ?? []))?.message).toMatch(
      /^Permission was denied for .*value\.ts\. These files could not be restored/u,
    );
  }),
);

it.effect("a registry that does not answer stops after 15 seconds", () =>
  Effect.gen(function* () {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    const fiber = yield* Effect.forkChild(Effect.flip(fetchPdfcnBlockEffect("invoice-minimal")));
    yield* TestClock.adjust("15 seconds");
    expect(failureOf(publicFailure(yield* Fiber.join(fiber)))).toMatchObject({
      code: "RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE",
      message: expect.stringMatching(/: the registry did not answer within 15 seconds\.$/u),
    });
  }),
);

it.effect("a registry that cannot be reached keeps the failed connection as its cause", () =>
  Effect.gen(function* () {
    const refused = Object.assign(new Error("connect"), { code: "ENOTFOUND", syscall: "connect" });
    vi.stubGlobal("fetch", () =>
      Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: refused })),
    );
    const error = yield* Effect.flip(fetchPdfcnBlockEffect("invoice-minimal"));
    expect(failureOf(publicFailure(error))).toMatchObject({
      message: expect.stringMatching(/invoice-minimal from https:.*\.json\.$/u),
      causes: [{ code: "RELKIT_CONNECTION_FAILED", found: "ENOTFOUND" }],
    });
  }),
);

it.effect("a certificate the registry fails with is named, not only that the fetch failed", () =>
  Effect.gen(function* () {
    const cause = Object.assign(new Error("self-signed certificate"), {
      code: "DEPTH_ZERO_SELF_SIGNED_CERT",
    });
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed", { cause })));
    const error = yield* Effect.flip(fetchPdfcnBlockEffect("invoice-minimal"));
    expect(failureOf(publicFailure(error))?.causes).toMatchObject([
      { message: "self-signed certificate" },
    ]);
  }),
);

it("a layout problem is a cause with its own code and file", () => {
  const issue = {
    code: "RELKIT_LAYOUT_MIXED",
    message: "Two service roots.",
    file: "src/a/service.ts",
    related: ["src/services/b/service.ts"],
  } as unknown as Parameters<typeof layoutFailure>[0][number];
  expect(failureOf(layoutFailure([issue]))).toMatchObject({
    code: "RELKIT_ADD_INVALID_PROJECT",
    causes: [{ code: "RELKIT_LAYOUT_MIXED", where: { file: "src/a/service.ts" } }],
  });
});

/** Discovers a project whose manifest has this text, or cannot be read. */
const discovered = Effect.fn("Test.discovered")(function* (
  files: Readonly<Record<string, string>>,
  readText?: GeneratorFileSystemService["readText"],
) {
  const { service } = yield* memoryFileSystem(files);
  const layer = Layer.succeed(GeneratorFileSystem, {
    ...service,
    ...(readText === undefined ? {} : { readText }),
  });
  const result = yield* Effect.result(
    discoverProjectEffect(root).pipe(Effect.provide(projectDiscoveryLive), Effect.provide(layer)),
  );

  return Result.isFailure(result) ? publicFailure(result.failure) : undefined;
});

it.effect(
  "a broken package.json is the project's error, and a locked one is not a wrong folder",
  () =>
    Effect.gen(function* () {
      const broken = yield* discovered({
        [`${root}/package.json`]: "{",
        [`${root}/relkit.config.ts`]: "export default {};",
      });
      expect(failureOf(broken)).toMatchObject({
        code: "RELKIT_ADD_INVALID_PROJECT",
        where: { file: "package.json", owner: "project" },
      });

      const missing = yield* discovered({});
      expect(missing).toMatchObject({
        message: `${root} is not a RelKit project (package.json and relkit.config.ts are required).`,
      });

      const locked = yield* discovered({}, (path) => Effect.fail(native("EACCES", path)));
      expect(
        failureOf(cliOriginalError(scaffoldFailure(cliAdapterError("add", locked)))),
      ).toMatchObject({ code: "RELKIT_FILE_ACCESS", found: "EACCES" });
    }),
);
