/**
 * What `relkit build` shows when it fails: the type errors and the bundler's errors of one run, each
 * with its place, in a terminal with the line of code and a count.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  },
  include: ["src/**/*.ts", "relkit.config.ts"],
});
const HANDLER = "src/hello/functions/hello.function.ts";

/** Runs one command on a project whose handler imports a missing file and has three type errors. */
async function failing(command: string, terminal: boolean, args: readonly string[] = []) {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), TSCONFIG);
  const path = join(root, HANDLER);
  const text = await readFile(path, "utf8");
  await writeFile(
    path,
    `${text}
export const later = () => import("./missing.js");
export const [a, b, c]: [number, number, number] = ["a", "b", "c"];
`,
  );
  const lines: string[] = [];
  const io = { stdout: (line: string) => lines.push(line), stderr: () => undefined };
  const code = await runCli([command, "--project-root", root, ...args], {
    io,
    installSignalHandlers: false,
    form: { terminal, columns: 100 },
  });

  return { code, text: lines.join("\n") };
}

test("a build shows its type errors and the bundler's errors together", async () => {
  const { code, text } = await failing("build", true);

  expect(code).toBe(1);
  expect(text).toContain(`▲  3 type errors in ${HANDLER}`);
  expect(text).toContain("export const [a, b, c]");
  expect(text).toContain('Could not resolve: "./missing.js"');
  expect(text.split("\n").at(-1)).toBe("4 type errors in 1 file. 1 bundler error in 1 file.");
}, 60_000);

test("a redirected build prints one line for each error", async () => {
  const { text } = await failing("build", false);
  const located = text.split("\n").filter((line) => /^[^ ]+:\d+:\d+ - error /u.test(line));

  expect(located).toHaveLength(5);
  expect(located.filter((line) => line.includes("RELKIT_BUILD_FAILED"))).toHaveLength(1);
  expect(text).not.toContain("type errors in");
}, 60_000);

test("a check shows the same type errors the same way", async () => {
  const built = await failing("build", true);
  const checked = await failing("check", true);
  const group = (text: string) => text.slice(text.indexOf("▲  3 type errors")).split("\n\n▲")[0];

  expect(group(checked.text)).toContain(`3 type errors in ${HANDLER}`);
  expect(group(checked.text)?.split("\n\n")[1]).toBe(group(built.text)?.split("\n\n")[1]!);
}, 60_000);
