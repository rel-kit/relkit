/**
 * The `RELKIT_*` diagnostics of `relkit check` are the same on a cache miss, on a hit and with
 * `--no-cache` (task 6.3 of `fast-start-and-build`): code, file, position and message. The route
 * module of the minimal fixture is made to break the route-module rule the project's compiler
 * enforces, so the diagnostic comes from the compiler; the unchanged fixture covers a check that
 * ends in the starter with a stored type-check verdict.
 */
import { afterEach, expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { editUnderStamps } from "./edit-under-stamps.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();
const bin = resolve(import.meta.dir, "../../src/bin.ts");
const children: Bun.Subprocess[] = [];
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
});

/** The fixture's route module, typed as something no route module may export. */
const UNTYPED_ROUTE = `import { defineRoute } from "relkit";
import hello from "../../../hello/service.js";

export const GET = defineRoute({
  id: "hello.route",
  target: hello.sayHello,
}) as unknown as number;
`;

/** One diagnostic as the comparison sees it. */
interface Seen {
  readonly code: string;
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
  readonly message: string;
}

/**
 * Copies the minimal fixture with a strict `tsconfig.json`, so the project's compiler runs.
 * @param route - Replacement source of its route module.
 * @returns The project root.
 */
async function project(route?: string) {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const compilerOptions = {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  };
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions, include: ["src/**/*.ts", "relkit.config.ts"] }),
  );
  if (route !== undefined) await writeFile(join(root, "src/routes/hello/[name]/route.ts"), route);
  return root;
}

/**
 * Runs the executable's `relkit check --json --timings=json`.
 * @param root - Project root, the command's directory.
 * @param extra - More arguments.
 * @returns Exit status, the `RELKIT_*` diagnostics, the cache outcome and the stages that ran.
 */
async function check(root: string, extra: readonly string[] = []) {
  const child = Bun.spawn([process.execPath, bin, "check", "--json", "--timings=json", ...extra], {
    cwd: root,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  children.push(child);
  const [stdout, stderr, status] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const result = JSON.parse(stdout) as { readonly diagnostics: readonly Seen[] };
  const document = stderr.split("\n").find((line) => line.startsWith('{"timings"'));
  const { timings } = JSON.parse(document!) as {
    readonly timings: { readonly stages: readonly { name: string; detail?: string }[] };
  };
  const diagnostics = result.diagnostics
    .filter(({ code }) => code.startsWith("RELKIT_"))
    .map(({ code, file, line, column, message }) => ({ code, file, line, column, message }));
  const outcome = timings.stages.find(({ name }) => name === "cache.outcome")?.detail;
  return { status, diagnostics, outcome, names: timings.stages.map(({ name }) => name) };
}

test("a diagnostic the compiler reports for RelKit is the same on a miss, a hit and without the cache", async () => {
  const root = await project(UNTYPED_ROUTE);
  const miss = await check(root);
  const hit = await check(root);
  const uncached = await check(root, ["--no-cache"]);
  expect(miss.outcome).toBe("miss");
  expect(hit.outcome).toBe("hit");
  expect(miss.status).toBe(1);
  expect(miss.diagnostics).toContainEqual({
    code: "RELKIT_ROUTE_MODULE_TYPE",
    file: "src/routes/hello/[name]/route.ts",
    line: 4,
    column: 14,
    message:
      "Route export GET must be a typed route descriptor, not a method table, handler, or untyped value.",
  });
  // The hit does not store or reuse a failed type-check: the compiler reports it again.
  expect(hit.names).toContain("check.stage.compiler");
  expect(hit).toMatchObject({ status: miss.status, diagnostics: miss.diagnostics });
  expect(uncached).toMatchObject({ status: miss.status, diagnostics: miss.diagnostics });
}, 120_000);

test("a check that ends in the starter reports what its first check reported", async () => {
  const root = await project();
  const first = await check(root);
  let last = first;
  const compiled = (names: readonly string[]) =>
    names.some((name) => name === "compiler.typecheck" || name.startsWith("check.stage."));
  for (let run = 0; run < 3 && compiled(last.names); run += 1) last = await check(root);
  expect(first.outcome).toBe("miss");
  expect(last.outcome).toBe("hit");
  expect(compiled(last.names)).toBe(false);
  expect(first.diagnostics.length).toBeGreaterThan(0);
  expect(last).toMatchObject({ status: first.status, diagnostics: first.diagnostics });
  // Content changed under the stamps of the last check: the starter's lookup hands it back.
  await editUnderStamps(root, "Howdy, ");
  const handedBack = await check(root);
  expect(handedBack.names).toContain("check.stage.lookup");
  expect(handedBack.outcome).toBe("miss");
  expect(handedBack).toMatchObject({ status: first.status, diagnostics: first.diagnostics });
}, 120_000);
