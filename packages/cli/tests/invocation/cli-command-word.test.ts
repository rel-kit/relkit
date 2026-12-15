/**
 * The command word `bin.ts` reads before the parser loads, to start the `relkit dev` server process
 * early (task 4.7 of `fast-start-and-build`): it follows the parser, so an option value is never
 * taken for the command.
 */
import { expect, test } from "bun:test";
import { startsDevServer } from "../../src/cli-command-word.js";

test("only an invocation the parser reads as relkit dev starts the server early", () => {
  expect(startsDevServer(["dev"])).toBe(true);
  expect(startsDevServer(["--json", "dev", "--project-root", "app"])).toBe(true);
  expect(startsDevServer(["dev", "--project-root=app", "--timings"])).toBe(true);
  expect(startsDevServer(["dev", "--prepare"])).toBe(false);
  expect(startsDevServer(["check", "--project-root", "dev"])).toBe(false);
  // The parser rejects a command option before the command; nothing runs.
  expect(startsDevServer(["--project-root", "dev", "check"])).toBe(false);
  expect(startsDevServer(["--help", "dev"])).toBe(false);
  expect(startsDevServer(["--completions", "dev"])).toBe(false);
});
