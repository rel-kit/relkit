/**
 * `relkit dev` ends with one failure and a failure status when the application cannot start or
 * ends later, and with no error when the user stops it. Each case runs the built command.
 */
import { afterAll, afterEach, expect, test } from "bun:test";
import { createDevFixture, functionSource, startDev } from "./dev-reload.fixture.js";
import type { DevProcess } from "./dev-reload.fixture.types.js";
import { FUNCTION_FILE as file } from "./failure-timing.js";

const fixture = createDevFixture();
// What Bun prepared in a project does not run on Node.
const fixtures = { bun: fixture, node: createDevFixture() };
let dev: DevProcess | undefined;

afterEach(async () => {
  await dev?.stop();
  fixture.write(file, functionSource("b1", "v0"));
}, 60_000);
afterAll(() => Object.values(fixtures).forEach(({ remove }) => remove()));

/** @returns The output of a run that ends by itself, and its exit code. */
async function ended(running: DevProcess) {
  dev = running;
  const exitCode = await Promise.race([
    running.exited,
    Bun.sleep(40_000).then(() => "still running"),
  ]);
  await Bun.sleep(100);

  return { exitCode, output: running.output() };
}

const count = (text: string, part: string) => text.split(part).length - 1;
const whenServed = (code: string) => `\nif (process.env.PORT !== undefined) { ${code} }\n`;

for (const host of ["bun", "node"] as const) {
  test(`on ${host}, an application that throws prints its error, its output and the outcome`, async () => {
    const thrown = whenServed('console.log("reading the key"); throw new Error("No key.");');
    const { root, write } = fixtures[host];
    write(file, `${functionSource("b1", "v1")}${thrown}`);
    const { exitCode, output } = await ended(await startDev(root, false, [], host));

    expect(exitCode).toBe(1);
    expect(output).toContain(`${file}:13:`);
    expect(output).toContain("error RELKIT_APP_START_FAILED: No key.");
    expect(output.match(/^reading the key$/gmu)).toHaveLength(1);
    expect(output.indexOf("No key.")).toBeLessThan(output.lastIndexOf("reading the key"));
    expect(output).not.toMatch(/ WARN |RELKIT_INTERNAL_ERROR/u);
  }, 60_000);
}

test("`--json` answers with the same failure", async () => {
  fixture.write(file, `${functionSource("b1", "v1")}${whenServed('throw new Error("No key.");')}`);
  const { exitCode, output } = await ended(await startDev(fixture.root, false, ["--json"]));
  const last = output
    .trim()
    .split("\n")
    .filter((line) => line.startsWith('{"error"'))
    .at(-1);

  expect(exitCode).toBe(1);
  expect(JSON.parse(last ?? "{}")).toMatchObject({
    error: { code: "RELKIT_APP_START_FAILED", message: "No key.", where: { file, line: 13 } },
  });
}, 60_000);

test("a project that fails its first check ends the command, also after an earlier start", async () => {
  fixture.write(file, functionSource("b1", "v1").replace("defineFunction({", "missing({"));
  const { exitCode, output } = await ended(await startDev(fixture.root, false));

  expect(exitCode).toBe(1);
  expect(output).toContain("RELKIT_DEV_COMPILE_FAILED");
  expect(output).toContain(file);
}, 60_000);

test("an application that ends while it serves stops the command with its error", async () => {
  const late = 'setTimeout(() => { throw new Error("late crash"); }, 20);';
  fixture.write(file, functionSource("b1", "v2", late));
  dev = await startDev(fixture.root, false);
  await dev.waitFor("/b1", "b1 v2");
  const { exitCode, output } = await ended(dev);

  expect(exitCode).toBe(1);
  expect(output).toContain("Development server failed");
  expect(output).toContain("error RELKIT_APP_EXITED: late crash");
  expect(count(output, "late crash")).toBe(2);
}, 60_000);

test("the reason of a stop prints also when the log hides errors", async () => {
  const late = 'setTimeout(() => { throw new Error("late crash"); }, 20);';
  fixture.write(file, functionSource("b1", "v3", late));
  dev = await startDev(fixture.root, false, ["--log-level", "fatal"]);
  await dev.waitFor("/b1", "b1 v3");
  const { exitCode, output } = await ended(dev);

  expect(exitCode).toBe(1);
  expect(output).toContain("error RELKIT_APP_EXITED: late crash");
}, 60_000);

test("on node, an application that handles uncaught errors goes on after a rejection", async () => {
  const late = 'setTimeout(() => { void Promise.reject(new Error("late")); }, 20);';
  const own = 'process.on("uncaughtException", (error) => console.log(`kept: ${error.message}`));';
  const { root, write } = fixtures.node;
  write(file, `${functionSource("b1", "v4", late)}${whenServed(own)}`);
  dev = await startDev(root, false, [], "node");
  await dev.waitFor("/b1", "b1 v4");
  await Bun.sleep(500);

  await dev.waitFor("/b1", "b1 v4");
  expect(dev.output()).toContain("kept: late");
}, 60_000);

test("a stop by the user prints no error", async () => {
  dev = await startDev(fixture.root, false);
  await dev.waitFor("/b1", "b1 v0");
  process.kill(dev.pid, "SIGINT");
  const { exitCode, output } = await ended(dev);

  expect(exitCode).toBe(130);
  expect(output).not.toMatch(/ ERROR |RELKIT_/u);
}, 60_000);
