/**
 * `relkit check` runs as three processes: the project is prepared, then its compiler runs beside
 * nothing but the small process that starts the stages, then the result is published.
 */
import { afterEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";
import { runCheck, shouldStageCheck } from "../src/check-stages.js";
import { CHECK_STAGE_FILES, CHECK_STAGE_VARIABLE } from "../src/check-stages.types.js";
import { CHECK_STAMPS_FILE, currentCheckStamps, keepCheckStamps } from "../src/check-stamps.js";
import { runCli } from "../src/main.js";

registerCommandCleanup();
const bin = resolve(import.meta.dir, "../src/bin.ts");
const children: Bun.Subprocess[] = [];
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
});

/** Copies a valid project whose compiler is a script. */
async function project(compiler: string): Promise<string> {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { strict: true }, include: ["src"] }),
  );
  const directory = join(root, "node_modules/typescript");
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({ name: "typescript", version: "7.0.2", bin: { tsc: "tsc.mjs" } }),
  );
  await writeFile(join(directory, "tsc.mjs"), compiler);
  return root;
}

/** Runs the CLI's executable, as a terminal would. */
function check(root: string, ...args: readonly string[]) {
  const child = Bun.spawn([process.execPath, bin, "check", "--project-root", root, ...args], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  children.push(child);
  return child;
}

/** Records every process under the check while the compiler runs. */
const RECORD = `import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const rows = execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss="], { encoding: "utf8" }).trim().split("\\n")
  .map((line) => line.trim().split(/\\s+/).map(Number));
const tree = (pid) => rows.filter(([, parent]) => parent === pid).flatMap(([child]) => [child, ...tree(child)]);
const ps = rows.find(([, parent]) => parent === process.pid)?.[0];
writeFileSync("compiler.json", JSON.stringify({
  others: tree(process.ppid).filter((pid) => pid !== process.pid && pid !== ps),
  parentKib: rows.find(([pid]) => pid === process.ppid)[2],
  args: process.argv.slice(2),
  stage: process.env.${CHECK_STAGE_VARIABLE} ?? null,
}));
`;

test("the compiler runs after every other process of the check has exited", async () => {
  const root = await project(RECORD);
  const child = check(root);
  expect(await child.exited).toBe(0);
  expect(await new Response(child.stdout).text()).toContain(`Checked ${root}`);
  const seen = JSON.parse(await readFile(join(root, "compiler.json"), "utf8"));
  expect(seen.others).toEqual([]);
  expect(seen.parentKib).toBeLessThan(100 * 1_024);
  expect(seen.args).toContain("--noEmit");
  expect(seen.stage).toBeNull();
  expect(existsSync(join(root, ".relkit/generated/application.graph.json"))).toBe(true);
}, 60_000);

test("a staged check prints what a check in one process prints", async () => {
  const error = `console.log("src/hello/service.ts(1,2): error TS2322: Not assignable.");process.exit(2);`;
  for (const compiler of ["", error]) {
    const root = await project(compiler);
    const child = check(root, "--json");
    const status = await child.exited;
    const staged = JSON.parse(await new Response(child.stdout).text());
    await rm(join(root, ".relkit"), { recursive: true, force: true });
    const stdout: string[] = [];
    const code = await runCli(["--json", "check", "--project-root", root], {
      io: { stdout: (line) => stdout.push(line), stderr: () => undefined },
      installSignalHandlers: false,
    });
    expect(status).toBe(compiler === "" ? 0 : 1);
    expect(code).toBe(status);
    expect(staged).toEqual(JSON.parse(stdout[0] ?? "null"));
    expect(
      (await readdir(join(root, ".relkit"))).filter((name) => name.startsWith("check-")),
    ).toEqual([]);
  }
}, 60_000);

test("a failure before the compiler ends the check", async () => {
  const root = await project(RECORD);
  await writeFile(join(root, "src/hello/service.ts"), `import "missing-package";\n`);
  const child = check(root);
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stdout).text()).toContain("RELKIT_EVALUATOR_IMPORT_FAILED");
  expect(existsSync(join(root, "compiler.json"))).toBe(false);
}, 60_000);

test("an interrupted compiler stops the check with the established status", async () => {
  const root = await project(
    `import { writeFileSync } from "node:fs"; writeFileSync("started", ""); setInterval(() => {}, 1000);`,
  );
  const child = check(root);
  while (!existsSync(join(root, "started"))) await Bun.sleep(20);
  child.kill("SIGTERM");
  expect(await child.exited).toBe(143);
  // The last stage runs in the starter, which reports the stop once and keeps no stamps.
  expect((await new Response(child.stderr).text()).split("Stopped.")).toHaveLength(2);
  expect(existsSync(join(root, CHECK_STAMPS_FILE))).toBe(false);
  expect(
    (await readdir(join(root, ".relkit"))).filter((name) => name.startsWith("check-")),
  ).toEqual([]);
}, 60_000);

test("a stop after the starter's lookup handed the check back ends the check as stopped", async () => {
  const root = await project("");
  const args = ["check", "--project-root", root];
  await mkdir(join(root, ".relkit/cache"), { recursive: true });
  keepCheckStamps(root, currentCheckStamps({ projectRoot: root, args, entry: bin }));
  const ran: string[] = [];
  const status = await runCheck({
    entry: bin,
    args,
    here: async (stage) => {
      const [name = "", directory = ""] = stage.split(/:(.*)/su);
      ran.push(name);
      if (name !== "lookup") return 129;
      // The stop lands after the lookup handed the check back, before the stages start.
      await writeFile(
        join(directory, CHECK_STAGE_FILES.handback),
        JSON.stringify({ damaged: false }),
      );
      process.emit("SIGHUP");
      return 0;
    },
  });
  expect(ran).toEqual(["lookup", "stopped-SIGHUP"]);
  expect(status).toBe(129);
  expect(existsSync(join(root, CHECK_STAMPS_FILE))).toBe(false);
});

test("only a plain check outside a stage is staged", () => {
  expect(shouldStageCheck(["check"], {})).toBe(true);
  expect(shouldStageCheck(["check", "--json"], {})).toBe(true);
  expect(shouldStageCheck(["build"], {})).toBe(false);
  expect(shouldStageCheck(["check"], { [CHECK_STAGE_VARIABLE]: "prepare:/tmp/x" })).toBe(false);
});
