/** One case per rule of the error-presentation guard, and the allow-list that may only shrink. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { presentationDrift, scanPresentation } from "../error-presentation.js";
import { presentationSites } from "../error-presentation-rules.js";

const FILE = "packages/cli/src/example.ts";
const PRINTER = "packages/relkit/src/diagnostics/failure-printer/plain.ts";
const rulesOf = (text: string, file = FILE) =>
  presentationSites(file, text).map(({ line, rule }) => `${line} ${rule}`);

test("an advice line typed by hand, except in the printer", () => {
  const source = "const lines = [`${message}\\n  next: ${fix}`, '  docs: ' + url];";

  expect(rulesOf(source)).toEqual(["1 advice-line", "1 advice-line"]);
  expect(rulesOf(source, PRINTER)).toEqual([]);
  expect(rulesOf('const text = "What comes next: a story";')).toEqual([]);
});

test("a message that starts with its code", () => {
  expect(rulesOf('throw new Error("RELKIT_A: It failed.");')).toEqual(["1 code-in-message"]);
  expect(rulesOf("throw new TypeError(`${code}: ${message}`);")).toEqual(["1 code-in-message"]);
  expect(rulesOf('new CliFailure({ message: "RELKIT_A: " + text });')).toEqual([
    "1 code-in-message",
  ]);
  expect(rulesOf("throw new Error(`${file}: it is not JSON.`);")).toEqual([]);
});

test("a direct write to the terminal", () => {
  const source = [
    "console.error(text);",
    "process.stderr.write(text);",
    "io.stdout(text);",
    "context.io.stderr(text);",
    "context.log.error(text);",
    "file.write(text);",
  ].join("\n");

  expect(rulesOf(source)).toEqual([1, 2, 3, 4].map((line) => `${line} terminal-write`));
});

test("a Clack line, only in a file that imports Clack", () => {
  const calls = "log.error(text); cancel(text);";

  expect(rulesOf(`import { cancel, log } from "@clack/prompts"; ${calls}`)).toEqual([
    "1 terminal-write",
    "1 terminal-write",
  ]);
  expect(rulesOf(calls)).toEqual([]);
});

test("a warning or error log without a code in its annotations", () => {
  expect(rulesOf("yield* Effect.logWarning(text);")).toEqual(["1 uncoded-log"]);
  expect(rulesOf("Effect.logError(text).pipe(Effect.annotateLogs({ connection }));")).toEqual([
    "1 uncoded-log",
  ]);
  expect(rulesOf("Effect.logError(text).pipe(Effect.annotateLogs({ code }));")).toEqual([]);
  expect(rulesOf('Effect.annotateLogs(Effect.logError(text), { code: "RELKIT_A" });')).toEqual([]);
  expect(rulesOf('Effect.logError("The code is wrong.");')).toEqual(["1 uncoded-log"]);
  expect(rulesOf("Effect.logInfo(text);")).toEqual([]);
});

test("a catch that is empty or loses what it caught", () => {
  expect(rulesOf("try { run(); } catch {}")).toEqual(["1 empty-catch"]);
  expect(rulesOf("try { run(); } catch { /* */ }")).toEqual(["1 empty-catch"]);
  expect(rulesOf("try { run(); } catch {\n  // The stream is closed.\n}")).toEqual([]);
  expect(rulesOf('try { run(); } catch { throw new Error("It failed."); }')).toEqual([
    "1 lost-cause",
  ]);
  expect(rulesOf('try { run(); } catch (cause) { return new AddError("x"); }')).toEqual([
    "1 lost-cause",
  ]);
  expect(rulesOf('try { run(); } catch (cause) { throw new Error("x", { cause }); }')).toEqual([]);
  expect(rulesOf('try { run(); } catch { throw fail("RELKIT_A", "It failed."); }')).toEqual([
    "1 lost-cause",
  ]);
  expect(rulesOf("try { run(); } catch (error) { throw error; }")).toEqual([]);
  expect(rulesOf("try { run(); } catch { return undefined; }")).toEqual([]);
});

test("server source inside a template string, at its line", () => {
  const source = "const server = `\nimport { a } from './a.js';\nconsole.error(${name});\n`;";

  expect(rulesOf(source)).toEqual(["3 terminal-write"]);
});

test("more sites and fewer sites than allowed are both a drift", () => {
  const site = { file: FILE, line: 3, rule: "terminal-write" } as const;
  const allowed = {
    file: FILE,
    rule: "terminal-write",
    count: 1,
    reason: "It is a sink.",
  } as const;

  expect(presentationDrift([site], [allowed])).toEqual([]);
  expect(presentationDrift([site, site], [allowed])[0]).toMatchObject({ found: 2, allowed: 1 });
  expect(presentationDrift([], [allowed])[0]).toMatchObject({ file: FILE, found: 0, allowed: 1 });
});

test("the scan reads every covered package", () => {
  const files = new Set(
    scanPresentation(resolve(import.meta.dir, "../..")).map(({ file }) => file.split("/")[1]),
  );

  expect([...files]).toEqual(expect.arrayContaining(["cli", "create-relkit", "relkit"]));
});
