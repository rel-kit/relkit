/** A mistyped command line gets the right one to copy, on its own line. */
import { join } from "node:path";
import { expect, test } from "vitest";
import { getCliHelpModel, runCli } from "../../src/main.js";

const project = join(import.meta.dirname, "../../../../examples/commerce");

async function run(argv: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const status = await runCli(argv, {
    installSignalHandlers: false,
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
  });

  return { status, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}

test("a near miss prints the command alone, then the list", async () => {
  const { status, stderr } = await run(["add", "constant"]);
  expect(status).toBe(2);
  expect(stderr.split("\n")).toContain("    relkit add constants");
  expect(stderr).toContain("Available subcommands: service, function,");
});

test("a missing part of `relkit add` gets a whole command", async () => {
  const route = await run(["add", "route", "--project-root", project]);
  expect(route.status).toBe(2);
  expect(route.stderr).toMatch(/^ {4}relkit add route \/orders --mode route/mu);
  const middleware = await run(["add", "middleware", "require-user", "--project-root", project]);
  expect(middleware.stderr).toContain("--path is required.");
  expect(middleware.stderr).toMatch(/^ {4}relkit add middleware .*--path \/account/mu);
});

test("a removed root command names its replacement", async () => {
  const { status, stderr } = await run(["deploy"]);
  expect(status).toBe(2);
  expect(stderr.split("\n")).toContain("    relkit docker");
});

test("an unknown root command lists the commands", async () => {
  const { stdout } = await run(["nosuch", "--json"]);
  expect(JSON.parse(stdout)).toMatchObject({
    error: { code: "RELKIT_UNKNOWN_COMMAND", message: 'Unknown command "nosuch".' },
  });
});

const names = getCliHelpModel("test").commands.map(({ name }) => name);

test.each(names)("--verbose is accepted before and after `%s`", async (name) => {
  for (const argv of [
    ["--verbose", name, "--help"],
    [name, "--verbose", "--help"],
  ]) {
    const { stderr } = await run(argv);
    expect(stderr).not.toContain("--verbose");
  }
});
