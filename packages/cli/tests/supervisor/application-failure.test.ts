/** Whose error an application's process reports, and where: the project, a package or RelKit. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, expect, test } from "vitest";
import { applicationFailure } from "../../src/supervisor/application-failure.js";

const base = realpathSync(mkdtempSync(join(tmpdir(), "relkit-app-failure-")));
const root = join(base, "app");
const file = (path: string, text = "") => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);

  return join(base, path);
};
const handler = file("app/src/orders.ts");
const dependency = file("app/node_modules/queue/index.js");
// A workspace link: RelKit's files are outside of the project and of any node_modules.
const relkit = file("workspace/relkit/src/runtime.ts");
file("workspace/relkit/package.json", '{ "name": "@relkit/redis" }');
const linked = file("workspace/shared/src/index.ts");
file("workspace/shared/package.json", '{ "name": "@acme/shared" }');

afterAll(() => rmSync(base, { recursive: true, force: true }));

/** @returns An error whose stack names the files, the throwing one first. */
function thrownIn(files: readonly string[], error = new Error("Broken.")): Error {
  error.stack = [
    `Error: ${error.message}`,
    ...files.map((path, index) => `    at step (${path}:${index + 3}:5)`),
  ].join("\n");

  return error;
}

test("an error of the project names its file and line", () => {
  expect(applicationFailure(thrownIn([handler]), root)).toMatchObject({
    code: "RELKIT_APP_START_FAILED",
    where: { file: "src/orders.ts", line: 3, column: 5 },
  });
});

test("a place above the stack is a file also when Node writes it as a URL", () => {
  const error = new SyntaxError("Unexpected token");
  const url = pathToFileURL(file("app/src/two words.ts")).href;
  error.stack = `${url}:7\nconst = 1;\n\nSyntaxError: Unexpected token`;

  expect(applicationFailure(error, root).where).toEqual({ file: "src/two words.ts", line: 7 });
});

test.each([
  `Cannot find package '@/platform' imported from`,
  `Package import specifier "#platform/db" is not defined in package ${root}/package.json imported from`,
  `Invalid module "@/platform/db" is not a valid package name imported from`,
])("the file of an import Node cannot resolve is the project's: %s", (words) => {
  const importer = file(
    "app/alias.ts",
    'export {};\nimport "#platform/db";\nimport "@/platform/db";',
  );
  const failure = applicationFailure(thrownIn([relkit], new Error(`${words} ${importer}`)), root);

  expect(failure).toMatchObject({ code: "RELKIT_APP_START_FAILED", where: { file: "alias.ts" } });
});

test("an apostrophe in a path does not end the name of the module", () => {
  const importer = file("app/o'brien/a.ts", 'import { on } from "./first";\nimport "./missing";');
  const missing = join(root, "o'brien/missing");
  const error = new Error(`Cannot find module '${missing}' imported from ${importer}`);

  expect(applicationFailure(error, root).where).toEqual({ file: "o'brien/a.ts", line: 2 });
});

test("an error inside RelKit called from a handler points at the handler", () => {
  expect(applicationFailure(thrownIn([relkit, handler]), root)).toMatchObject({
    code: "RELKIT_APP_START_FAILED",
    where: { file: "src/orders.ts", line: 4 },
  });
});

test("only an error with nothing but RelKit on its stack is an internal one", () => {
  expect(applicationFailure(thrownIn([relkit]), root).code).toBe("RELKIT_INTERNAL_ERROR");
  expect(applicationFailure(thrownIn([dependency, relkit]), root).code).toBe(
    "RELKIT_APP_START_FAILED",
  );
});

test("a linked package that is not RelKit's is not blamed on RelKit", () => {
  expect(applicationFailure(thrownIn([linked, relkit]), root).code).toBe("RELKIT_APP_START_FAILED");
});

test("a database that is down is a connection failure, also behind a driver's error", () => {
  const refused = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
    code: "ECONNREFUSED",
    syscall: "connect",
    address: "127.0.0.1",
    port: 5432,
  });
  const wrapped = thrownIn([relkit], new Error("Failed query", { cause: refused }));

  expect(applicationFailure(wrapped, root).code).toBe("RELKIT_CONNECTION_FAILED");
});

test("several errors at once are the causes of one", () => {
  const both = new AggregateError([thrownIn([handler]), thrownIn([dependency])], "Two failed.");
  const failure = applicationFailure(both, root);

  expect(failure.message).toBe("Two failed.");
  expect(failure.causes).toHaveLength(2);
});
