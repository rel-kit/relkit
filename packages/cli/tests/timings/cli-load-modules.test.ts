/**
 * What loading the built CLI and the `relkit dev` command imports (task 4.10 of
 * `fast-start-and-build`): neither loads the whole `effect` barrel, and the dev command does not
 * load the `relkit/runtime-hono/prepared` barrel, which the build stage needs only two leaf values
 * of. Each of them costs tens of milliseconds of "load the CLI" or "load the command".
 */
import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../../dist/", import.meta.url));

/**
 * Lists the modules a fresh process holds after importing the CLI and then the given modules.
 * @param modules - Paths under `dist`, imported after `main.js`.
 * @returns Absolute module paths.
 */
function loadedModules(modules: readonly string[]): readonly string[] {
  const script = [
    `await import(${JSON.stringify(`${DIST}main.js`)});`,
    ...modules.map((module) => `await import(${JSON.stringify(`${DIST}${module}`)});`),
    // Bun lists ES modules here too.
    "console.log(JSON.stringify(Object.keys(require.cache)));",
  ].join("\n");
  const result = Bun.spawnSync([process.execPath, "-e", script], {
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(result.exitCode).toBe(0);
  const loaded = JSON.parse(result.stdout.toString()) as string[];
  expect(loaded).toContain(`${DIST}main.js`);
  return loaded;
}

const barrel = (module: string) => /[\\/]effect[\\/]dist[\\/]index\.js$/u.test(module);
const prepared = (module: string) =>
  /[\\/]relkit[\\/]dist[\\/]runtime-hono[\\/]prepared-app\.js$/u.test(module);

test("loading the CLI does not load the whole effect barrel", () => {
  expect(loadedModules([]).filter(barrel)).toEqual([]);
});

test("loading the dev command loads neither barrel", () => {
  const modules = loadedModules([
    "auth/auth-stale-gate.js",
    "supervisor/candidate-prewarm.js",
    "commands/dev-command.js",
    "services/dev.service.js",
  ]);
  expect(modules.filter(barrel)).toEqual([]);
  expect(modules.filter(prepared)).toEqual([]);
});
