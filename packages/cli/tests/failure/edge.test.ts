/** Failures outside `runCli` print like every other failure, in text and with `--json`. */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { EdgeError, reportEdgeFailure } from "../../src/edge-failure.js";
import { runCheck } from "../../src/check-stages.js";
import { CHECK_STAGE_VARIABLE } from "../../src/check-stages.types.js";
import { currentCheckStage } from "../../src/commands/check-stage.js";
import { loadCommand } from "../../src/command-load.js";
import { recordOf } from "../../src/cli-failure.js";
import { runCliEffect } from "../../src/cli-runtime.js";
import { handOffToBun } from "../../src/runtime/bun-handoff.js";
import { presentTimingsAtExit } from "../../src/timings/timings-present.js";
import { Effect, Layer } from "effect";
import { runBinary } from "./run-binary.js";

let folder = "";
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "relkit-edge-"));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

async function reported(error: unknown, args: readonly string[]) {
  const written: Record<"stdout" | "stderr", string> = { stdout: "", stderr: "" };
  const originals = { stdout: process.stdout.write, stderr: process.stderr.write };
  for (const name of ["stdout", "stderr"] as const) {
    process[name].write = ((text: string) => {
      written[name] += text;

      return true;
    }) as typeof process.stdout.write;
  }
  try {
    const status = await reportEdgeFailure(error, args);

    return { status, ...written };
  } finally {
    process.stdout.write = originals.stdout;
    process.stderr.write = originals.stderr;
  }
}

describe("a temporary folder that cannot be made", () => {
  test("names the folder and the variable in text", () => {
    const { status, stdout, stderr } = runBinary(["check"], { env: { TMPDIR: "/nope" } });
    expect(status).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("RELKIT_CHECK_STAGE_FAILED: The check could not create");
    expect(stderr).toContain("cause: RELKIT_FILE_MISSING: The file /nope does not exist.");
    expect(stderr).toContain("next: Point the `TMPDIR` variable");
    expect(stderr).not.toMatch(/^\s+at /mu);
  });

  test("is one JSON document with --json", () => {
    const { stdout, stderr } = runBinary(["check", "--json"], { env: { TMPDIR: "/nope" } });
    expect(stderr).toBe("");
    expect(JSON.parse(stdout)).toMatchObject({
      ok: false,
      error: {
        code: "RELKIT_CHECK_STAGE_FAILED",
        causes: [{ code: "RELKIT_FILE_MISSING", found: "ENOENT" }],
      },
    });
  });
});

describe.each([
  ["a module that cannot be loaded", "RELKIT_CLI_START_FAILED"],
  ["a stage file that is not JSON", "RELKIT_CHECK_STAGE_FAILED"],
])("%s", (_name, code) => {
  const error = new EdgeError(code, "The step failed.", new Error("Unexpected end of input"));

  test("prints its code, cause and docs link", async () => {
    const { status, stderr } = await reported(error, ["check"]);
    expect(status).toBe(1);
    expect(stderr).toContain(`${code}: The step failed.`);
    expect(stderr).toContain("Unexpected end of input");
    expect(stderr).toContain("docs: https://relkit.dev/docs/errors/");
  });

  test("is one JSON document with --json", async () => {
    const { stdout, stderr } = await reported(error, ["check", "--json"]);
    expect(stderr).toBe("");
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, error: { code } });
  });
});

test("a raw error prints without its stack, and with it under --verbose", async () => {
  const short = await reported(new Error("boom"), ["check"]);
  expect(short.stderr).toContain("RELKIT_INTERNAL_ERROR: boom");
  expect(short.stderr).not.toContain("edge.test.ts");
  const full = await reported(new Error("boom"), ["check", "--verbose"]);
  expect(full.stderr).toContain("edge.test.ts");
});

test("a child process reports an uncaught error and ends with status 1", async () => {
  const script = join(folder, "child.ts");
  const module = JSON.stringify(join(import.meta.dirname, "../../src/edge-failure.ts"));
  await writeFile(
    script,
    `import { installEdgeHandlers } from ${module};
installEdgeHandlers();
setTimeout(() => { throw new Error("lost"); }, 0);
setInterval(() => undefined, 1000);`,
  );
  const { spawnSync } = await import("node:child_process");
  const child = spawnSync("bun", [script], { encoding: "utf8", timeout: 20_000 });
  expect(child.status).toBe(1);
  expect(child.stderr).toContain("RELKIT_INTERNAL_ERROR: lost");
  expect(child.stderr).not.toContain("child.ts:");
});

/** Runs a staged check whose first step leaves the given compiler file. */
function stagedCheck(compiler: string) {
  const entry = join(folder, `prepare-${compiler.length}.mjs`);
  const work = writeFile(
    entry,
    `import { writeFileSync } from "node:fs";
const directory = process.env.${CHECK_STAGE_VARIABLE}.replace("prepare:", "");
writeFileSync(directory + "/compiler.json", ${JSON.stringify(compiler)});`,
  );

  return work
    .then(() => runCheck({ entry, args: ["check", "--no-cache"], here: async () => 0 }))
    .then(
      () => undefined,
      (error: unknown) => error,
    );
}

test("a corrupt file between the stages of a check is named, in text and --json", async () => {
  const error = await stagedCheck("{ not json");
  const text = await reported(error, ["check"]);
  expect(text.stderr).toContain(
    "RELKIT_CHECK_STAGE_FAILED: The check could not read what its first step prepared.",
  );
  expect(text.stderr).toContain("cause: ");
  const json = await reported(error, ["check", "--json"]);
  expect(JSON.parse(json.stdout)).toMatchObject({ error: { code: "RELKIT_CHECK_STAGE_FAILED" } });
});

test("a corrupt file read by the last stage of a check is named", () => {
  const stage = currentCheckStage({ [CHECK_STAGE_VARIABLE]: `finish:${folder}` });
  expect(stage?.kind).toBe("finish");
  if (stage?.kind === "finish") {
    expect(() => stage.read()).toThrowError(
      expect.objectContaining({ code: "RELKIT_CHECK_STAGE_FAILED" }),
    );
  }
});

test("a command whose modules cannot be loaded has its own code", async () => {
  const command = loadCommand(
    () => Promise.reject(new Error("Cannot find module './gone.js'")),
    () => Effect.succeed(0),
  );
  const error = await runCliEffect(command, Layer.empty).catch((cause: unknown) => cause);
  expect(recordOf(error)).toMatchObject({
    code: "RELKIT_CLI_START_FAILED",
    causes: [{ message: "Cannot find module './gone.js'" }],
  });
});

test("a Bun that cannot be started leaves a warning, and the command runs on Node", async () => {
  vi.stubEnv("PATH", "/nothing");
  const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    expect(await handOffToBun("/entry.js", ["check"])).toBeUndefined();
    expect(String(write.mock.calls[0]?.[0])).toMatch(/^warning RELKIT_BUN_REQUIRED: /u);
  } finally {
    write.mockRestore();
    vi.unstubAllEnvs();
  }
});

test("timings that cannot be printed are a coded warning", () => {
  const lines: string[] = [];
  presentTimingsAtExit({
    recorder: {
      reported: () => {
        throw new Error("the recorder is gone");
      },
    } as unknown as Parameters<typeof presentTimingsAtExit>[0]["recorder"],
    write: (line) => lines.push(line),
  });
  expect(lines[0]).toBe("warning RELKIT_TIMINGS_FAILED: The timings could not be printed.");
  expect(lines.join("\n")).toContain("the recorder is gone");
});

describe("an error nothing caught", () => {
  /** Runs the executable's own `run` with a command that crashes and holds the process open. */
  async function crash(args: readonly string[]) {
    const bin = JSON.stringify(join(import.meta.dirname, "../../src/bin.ts"));
    const main = JSON.stringify(join(import.meta.dirname, "../../src/main.ts"));
    const script = join(folder, "crash.ts");
    await writeFile(
      script,
      `import { mock } from "bun:test";
import { spawn } from "node:child_process";
const real = { ...(await import(${main})) };
mock.module(${main}, () => ({
  ...real,
  runCli: (argv, runtime) => real.runCli(["create", "demo", ...argv.slice(1)], {
    ...runtime,
    loadCreateRelkit: async () => ({
      normalizeCreateOptions: () => ({ name: "demo" }),
      generateProject: (_options, context) => new Promise((_resolve, reject) => {
        const child = spawn("sleep", ["60"]);
        process.stderr.write("child " + child.pid + "\\n");
        context.signal.addEventListener("abort", () => {
          child.kill();
          child.once("close", () => reject(context.signal.reason));
        });
        setTimeout(() => { throw new Error("lost in a timer"); }, 10);
      }),
    }),
  }),
}));
const { run } = await import(${bin});
process.exit(await run(${JSON.stringify(args)}));`,
    );
    const { spawnSync } = await import("node:child_process");
    const { status, stdout, stderr } = spawnSync("bun", [script], {
      encoding: "utf8",
      timeout: 20_000,
    });
    const pid = Number(/child (\d+)/u.exec(stderr)?.[1]);

    return { status, stdout, stderr, pid };
  }

  test("prints as a record after the cleanup, which leaves no process behind", async () => {
    const { status, stderr, pid } = await crash(["create"]);
    expect(status).toBe(1);
    expect(stderr).toContain("RELKIT_INTERNAL_ERROR: lost in a timer");
    expect(stderr).not.toContain("crash.ts:");
    expect(() => process.kill(pid, 0)).toThrow();
  });

  test("is one JSON document with --json", async () => {
    const { stdout } = await crash(["create", "--json"]);
    expect(JSON.parse(stdout)).toMatchObject({ error: { message: "lost in a timer" } });
  });
});
