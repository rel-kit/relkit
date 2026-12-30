/** What a migration says when it cannot check, cannot publish, or cannot put the files back. */
import { expect, it } from "@effect/vitest";
import { Deferred, Effect, Fiber } from "effect";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { halfDone } from "../../src/cli-outcome.js";
import { reportingMigrationFailure } from "../../src/commands/migrate-failure.js";
import type { CliCommandContext } from "../../src/main-support.js";
import { runCli } from "../../src/main.js";
import { cliAdapterError } from "../../src/cli-errors.js";
import { fail, recordOf } from "../../src/cli-failure.js";
import { applyCodeRules } from "../../src/migration/code-apply.js";
import type { CodeRule, CodeRuleContext } from "../../src/migration/code-migration.types.js";
import { uncommittedFile } from "../../src/migration/git-status.js";
import { assertNoActiveLayoutDev } from "../../src/migration/layout-active-dev.js";
import { publishGuarded } from "../../src/migration/recovery.js";
import { CliProcess } from "../../src/services/process.service.js";
import type { ProcessOutput, ProcessRequest } from "../../src/services/process.types.js";

const RECORD = "/app/.relkit/migrations/1/receipt.json";
const diskFull = cliAdapterError(
  "test",
  Object.assign(new Error("no space"), { code: "ENOSPC", syscall: "write", path: "/app/a.ts" }),
);

/** Publishes with the given ending of each step. */
function published<A, E1, E2>(publish: Effect.Effect<A, E1>, restore: Effect.Effect<void, E2>) {
  return publishGuarded(Effect.succeed({ path: RECORD }), {
    publish: () => publish,
    restore: () => restore,
    rollback: "relkit migrate --rollback",
  });
}

/** Answers each command a guard runs. */
function answering(
  answer: (request: ProcessRequest) => Partial<ProcessOutput> | undefined,
): CliProcess["Service"] {
  return {
    run: (request) => {
      const output = answer(request);

      return output === undefined
        ? Effect.fail(
            cliAdapterError(
              "process.run",
              Object.assign(new Error(`spawn ${request.command} ENOENT`), { code: "ENOENT" }),
            ),
          )
        : Effect.succeed({ exitCode: 0, stdout: "", stderr: "", ...output } as ProcessOutput);
    },
  } as CliProcess["Service"];
}

it.effect("a failed restore comes first, with the record, before the failure that started it", () =>
  Effect.gen(function* () {
    const failure = recordOf(
      yield* Effect.flip(
        published(
          Effect.fail(fail("RELKIT_MIGRATE_CONCURRENT_EDIT", "a.ts changed.")),
          Effect.fail(diskFull),
        ),
      ),
    );
    expect(failure.code).toBe("RELKIT_MIGRATE_RECOVERY_FAILED");
    expect(failure.message).toContain(RECORD);
    expect(failure.fix?.command).toBe(`relkit migrate --rollback ${RECORD}`);
    expect(failure.causes?.map(({ code }) => code)).toEqual([
      "RELKIT_DISK_FULL",
      "RELKIT_MIGRATE_CONCURRENT_EDIT",
    ]);
  }),
);

it.effect("a restore stopped by a later edit keeps its own code", () =>
  Effect.gen(function* () {
    const failure = yield* Effect.flip(
      published(
        Effect.fail(diskFull),
        Effect.fail(fail("RELKIT_LAYOUT_RECOVERY_CONFLICT", "b.ts was edited.")),
      ),
    );
    expect(failure).toMatchObject({ code: "RELKIT_LAYOUT_RECOVERY_CONFLICT" });
  }),
);

it.effect("a failure whose files were put back says so and keeps its code", () =>
  Effect.gen(function* () {
    const failure = recordOf(yield* Effect.flip(published(Effect.fail(diskFull), Effect.void)));
    expect(failure.code).toBe("RELKIT_DISK_FULL");
    expect(failure.suggestion).toBeUndefined();
    expect(failure.outcome).toBe("Every file the command had changed was put back.");
  }),
);

it.effect("an interrupted publication is put back too", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    let restored = false;
    const fiber = yield* Effect.forkChild(
      published(
        Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
        Effect.sync(() => {
          restored = true;
        }),
      ),
    );
    yield* Deferred.await(started);
    yield* Fiber.interrupt(fiber);
    expect(restored).toBe(true);
  }),
);

it.effect("Ctrl+C still reports files that could not be put back", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const results: unknown[] = [];
    const context = {
      command: "rename",
      reporter: { output: (value: unknown) => results.push(value) },
    } as unknown as CliCommandContext;
    const fiber = yield* Effect.forkChild(
      reportingMigrationFailure(
        published(
          Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
          Effect.fail(diskFull),
        ),
        context,
        "RELKIT_RENAME_FAILED",
      ),
    );
    yield* Deferred.await(started);
    yield* Fiber.interrupt(fiber);
    expect(results).toMatchObject([{ error: { code: "RELKIT_MIGRATE_RECOVERY_FAILED" } }]);
    expect(halfDone("rename", ["rename", "a", "b", "--write"])).toContain(".relkit/migrations");
  }),
);

it.effect("a missing or failing git is not an uncommitted change", () =>
  Effect.gen(function* () {
    const code = "RELKIT_MIGRATE_GIT_UNAVAILABLE";
    const check = (answer: Parameters<typeof answering>[0]) =>
      uncommittedFile("/app", ["a.ts"], code).pipe(
        Effect.provideService(CliProcess, answering(answer)),
      );
    const missing = recordOf(yield* Effect.flip(check(() => undefined)));
    expect(missing.code).toBe(code);
    expect(missing.message).toContain("could not be run");
    const failing = recordOf(
      yield* Effect.flip(
        check(({ args }) =>
          args[0] === "diff" ? { exitCode: 1, stderr: "fatal: bad index file" } : {},
        ),
      ),
    );
    expect(failing.code).toBe(code);
    expect(failing.output?.text).toContain("bad index file");
    expect(yield* check(({ args }) => (args[0] === "diff" ? { stdout: "a.ts\0" } : {}))).toBe(
      "a.ts",
    );
    const fatal = (stderr: string) => check(() => ({ exitCode: 128, stderr }));
    expect(yield* fatal("fatal: not a git repository (or any parent)")).toBeUndefined();
    const refused = recordOf(yield* Effect.flip(fatal("fatal: detected dubious ownership")));
    expect(refused.output?.text).toContain("dubious ownership");
  }),
);

it.effect("a missing ps or lsof names the tool", () =>
  Effect.gen(function* () {
    for (const tool of ["ps", "lsof"]) {
      const failure = yield* assertNoActiveLayoutDev(tmpdir()).pipe(
        Effect.provideService(
          CliProcess,
          answering(({ command }) =>
            command === tool ? undefined : { stdout: "  12345 bun run dev\n" },
          ),
        ),
        Effect.flip,
      );
      expect(failure).toMatchObject({ code: "RELKIT_LAYOUT_PROCESS_INSPECTION_UNAVAILABLE" });
      expect(failure.message).toContain(`\`${tool}\``);
    }
  }),
);

it("rules that never settle give one coded finding", () => {
  const restless: CodeRule = {
    id: "restless",
    summary: "",
    guide: "",
    appliesTo: () => true,
    apply: ({ text }) => ({ text: `${text}x`, findings: [] }),
  };
  const { findings } = applyCodeRules(
    [{ path: "a.ts", text: "" }],
    { sources: new Map(), root: "/app", rootExports: new Set(), version: "1" } as CodeRuleContext,
    [restless],
  );
  expect(findings.at(-1)).toMatchObject({ code: "RELKIT_MIGRATE_UNSETTLED" });
});

it("a missing rollback record is named", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-migrate-record-"));
  const record = ".relkit/migrations/00000000-0000-0000-0000-000000000000/receipt.json";
  try {
    await writeFile(join(root, "package.json"), "{}");
    for (const [layout, code] of [
      [[], "RELKIT_MIGRATE_RECEIPT_INVALID"],
      [["layout"], "RELKIT_LAYOUT_RECEIPT_INVALID"],
    ] as const) {
      const lines: string[] = [];
      const status = await runCli(
        ["migrate", ...layout, "--project-root", root, "--rollback", record],
        {
          installSignalHandlers: false,
          io: { stdout: (line) => lines.push(line), stderr: () => undefined },
        },
      );
      expect(status).toBe(1);
      expect(lines.join("\n")).toContain(`${code}: There is no migration record at ${record}.`);
      expect(lines.join("\n")).toContain("docs: ");
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("a refused layout migration lists its conflicts as findings", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-migrate-conflict-"));
  try {
    await mkdir(join(root, "src/hello"), { recursive: true });
    await writeFile(join(root, "package.json"), '{ "name": "app" }');
    await writeFile(join(root, "relkit.config.ts"), "export default {};\n");
    await writeFile(
      join(root, "src/hello/service.ts"),
      'import { defineService } from "relkit";\nexport default defineService({ functions: {} });\n',
    );
    await mkdir(join(root, "src/services/hello"), { recursive: true });
    await writeFile(join(root, "src/services/hello/notes.md"), "Not part of the move.");
    const run = async (...flags: string[]) => {
      const lines: string[] = [];
      const status = await runCli([...flags, "migrate", "layout", "--project-root", root], {
        installSignalHandlers: false,
        io: { stdout: (line) => lines.push(line), stderr: () => undefined },
      });

      return { status, text: lines.join("\n") };
    };
    const text = await run();
    expect(text.status, text.text).toBe(1);
    expect(text.text).toContain("RELKIT_LAYOUT_CONFLICT");
    expect(text.text).toContain("src/services/hello");
    expect(text.text).not.toContain('"conflicts"');
    const json = JSON.parse((await run("--json")).text);
    expect(json.conflicts).toHaveLength(1);
    expect(json.error).toMatchObject({ code: "RELKIT_LAYOUT_CONFLICT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("a broken tsconfig.json is named with its code and file", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-migrate-tsconfig-"));
  const lines: string[] = [];
  try {
    await mkdir(join(root, "src/hello"), { recursive: true });
    await writeFile(join(root, "package.json"), '{ "name": "app" }');
    await writeFile(join(root, "relkit.config.ts"), "export default {};\n");
    await writeFile(
      join(root, "src/hello/service.ts"),
      'import { defineService } from "relkit";\nexport default defineService({ functions: {} });\n',
    );
    await writeFile(join(root, "tsconfig.json"), '{ "include": [');
    const status = await runCli(["migrate", "layout", "--project-root", root], {
      installSignalHandlers: false,
      io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
    });

    expect(status).toBe(1);
    expect(lines.join("\n")).toContain("RELKIT_SOURCE_RESOLUTION");
    expect(lines.join("\n")).toContain("tsconfig.json");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
