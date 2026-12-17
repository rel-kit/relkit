/**
 * Verifies `--timings` end to end on `relkit check` and `relkit build` in this process: standard
 * output is the same with and without the option, nothing is added to standard error without it,
 * the table lists the check's stages and ends with the total, `--timings=json` writes one
 * parseable document on a line of its own whose top-level stages and outside time add up to the
 * total, and a command without stages rejects the option as it rejects any unknown one and prints
 * no report.
 */
import { expect, test } from "bun:test";
import { runCli } from "../../src/main.js";
import { parseProjectArgs } from "../../src/commands/project-args.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

/**
 * Runs one CLI invocation and collects both streams.
 * @param args - CLI arguments.
 * @returns Exit status and the lines written to each stream.
 */
async function run(args: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runCli(args, {
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
    installSignalHandlers: false,
  });
  return { code, stdout, stderr };
}

test("check prints a stage table on standard error and leaves standard output unchanged", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const plain = await run(["check", "--project-root", root]);
  // `--no-cache`: the first run stored the result, and a hit would skip the stages listed below.
  const timed = await run(["check", "--project-root", root, "--timings", "--no-cache"]);
  expect(plain.code).toBe(0);
  expect(timed.code).toBe(0);
  expect(timed.stdout).toEqual(plain.stdout);
  expect(plain.stderr.some((line) => line.startsWith("timings"))).toBe(false);
  const table = timed.stderr.slice(timed.stderr.indexOf("timings"));
  const labels = table.map((line) => line.trim().replace(/ +\d+ ms$/, ""));
  const order = ["check", "load relkit.config.ts", "evaluate modules", "build the graph"];
  const positions = order.map((label) =>
    labels.findIndex((line) => line === label || line.startsWith(`${label} (`)),
  );
  expect(positions.every((position) => position > 0)).toBe(true);
  expect([...positions].sort((left, right) => left - right)).toEqual(positions);
  expect(table.at(-1)).toMatch(/^ {2}total +\d+ ms$/);
});

test("build --timings=json writes one document whose durations add up to the total", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const timed = await run(["build", "--project-root", root, "--timings=json"]);
  expect(timed.code).toBe(0);
  // The document starts on a line of its own.
  const documents = timed.stderr.filter((line) => line.startsWith('\n{"timings"'));
  expect(documents).toHaveLength(1);
  const { timings } = JSON.parse(documents[0]!.trim()) as {
    readonly timings: {
      readonly total: number;
      readonly outside: number;
      readonly stages: readonly {
        readonly name: string;
        readonly duration: number;
        readonly depth: number;
      }[];
    };
  };
  const topLevel = timings.stages.filter((stage) => stage.depth === 0);
  expect(topLevel.reduce((sum, stage) => sum + stage.duration, 0) + timings.outside).toBe(
    timings.total,
  );
  expect(timings.stages.map((stage) => stage.name)).toEqual(
    expect.arrayContaining(["project.check", "compiler.typecheck", "build.stage"]),
  );
});

test("dev, check and build accept --timings; other commands reject it and print no timings", async () => {
  for (const command of ["dev", "check", "build"])
    expect(parseProjectArgs(["--timings"], command).timings).toBe(true);
  expect(() => parseProjectArgs(["--timings"], "start")).toThrow("Unknown start option: --timings");
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const timed = await run(["start", "--project-root", root, "--timings=json"]);
  expect(timed.code).not.toBe(0);
  expect(timed.stderr.some((line) => line === "timings" || line.includes('{"timings"'))).toBe(
    false,
  );
});
