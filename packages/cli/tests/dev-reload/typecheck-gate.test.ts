/**
 * `relkit dev`'s type-check waits for a save's reload (task 5.6). While the gate is held, as it is
 * from a save's admission until its reload is served, the checker is paused and starts no pass
 * for the save; once released it checks the save and still reports its type error. The checker
 * is a stand-in `tsgo` that watches `src/a.ts`, records each pass it starts, and reports one
 * error while the file holds `broken`.
 */
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "bun:test";
import { Effect } from "effect";
import { acquireTypecheckWatch } from "../../src/dev-reload/typecheck-watch.js";
import { typecheckGate } from "../../src/dev-reload/typecheck-gate.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import type { DevLogEvent } from "../../src/commands/dev.types.js";

let root: string | undefined;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
});

/**
 * Creates a project whose checker is the stand-in.
 * @returns The project root.
 */
function project(): string {
  const dir = mkdtempSync(join(tmpdir(), "relkit-typecheck-gate-"));
  writeFileSync(join(dir, "tsconfig.json"), "{}\n");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.ts"), "export const a = 0;\n");
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  const checker = join(dir, "node_modules/.bin/tsgo");
  const file = JSON.stringify(join(dir, "src/a.ts"));
  writeFileSync(
    checker,
    `#!/usr/bin/env node
const fs = require("node:fs");
const pass = (label) => {
  fs.appendFileSync(${JSON.stringify(join(dir, "passes"))}, Date.now() + "\\n");
  console.log("12:00:00 AM - " + label);
  const broken = fs.readFileSync(${file}, "utf8").includes("broken");
  if (broken) console.log("src/a.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'.");
  console.log("12:00:00 AM - Found " + (broken ? 1 : 0) + " errors. Watching for file changes.");
};
pass("Starting compilation in watch mode...");
fs.watch(${file}, () => pass("File change detected. Starting incremental compilation..."));
setInterval(() => undefined, 1000);
`,
  );
  chmodSync(checker, 0o755);
  return dir;
}

/** The times at which the checker started a pass. */
function passes(dir: string): readonly number[] {
  try {
    return readFileSync(join(dir, "passes"), "utf8").trim().split("\n").map(Number);
  } catch {
    return [];
  }
}

test("a held checker starts its pass for a save only after release, and reports its error", async () => {
  root = project();
  const dir = root;
  const gate = typecheckGate();
  const records: DevLogEvent[] = [];
  let released = 0;
  let duringHold: readonly number[] = [];
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* acquireTypecheckWatch(dir, (record) => records.push(record), { gate });
        yield* Effect.promise(async () => {
          while (passes(dir).length === 0) await Bun.sleep(25);
          await Bun.sleep(300);
          gate.hold();
          writeFileSync(join(dir, "src/a.ts"), 'export const broken: number = "text";\n');
          await Bun.sleep(1_000);
          duringHold = passes(dir);
          released = Date.now();
          gate.release();
          await Bun.sleep(1_000);
        });
      }),
    ).pipe(Effect.provide(cleanupLayer)),
  );
  expect(duringHold).toHaveLength(1);
  const after = passes(dir).slice(1);
  expect(after.length).toBeGreaterThan(0);
  expect(after.every((time) => time >= released)).toBe(true);
  const failed = records.filter((record) => record.event === "dev.typecheck.failed");
  expect(failed).toHaveLength(1);
}, 15_000);

test("a checker started while the gate is held starts paused", () => {
  const gate = typecheckGate();
  const calls: boolean[] = [];
  gate.hold();
  gate.attach((paused) => calls.push(paused));
  gate.release();
  expect(calls).toEqual([true, false]);
});

test("a checker that exited or was replaced is no longer signalled", () => {
  const gate = typecheckGate();
  const first: boolean[] = [];
  const second: boolean[] = [];
  const detachFirst = gate.attach((paused) => first.push(paused));
  const detachSecond = gate.attach((paused) => second.push(paused));
  // The first checker's exit comes after the second was attached: it leaves the second in place.
  detachFirst();
  gate.hold();
  detachSecond();
  gate.release();
  expect(first).toEqual([]);
  expect(second).toEqual([true]);
});

test("a checker that exits before its first pass still ends the first pass", async () => {
  root = project();
  writeFileSync(join(root, "node_modules/.bin/tsgo"), "#!/usr/bin/env node\nprocess.exit(1);\n");
  const dir = root;
  let ended = false;
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* acquireTypecheckWatch(dir, () => undefined, { onFirstPass: () => (ended = true) });
        yield* Effect.promise(async () => {
          for (let waited = 0; !ended && waited < 5_000; waited += 25) await Bun.sleep(25);
        });
      }),
    ).pipe(Effect.provide(cleanupLayer)),
  );
  expect(ended).toBe(true);
}, 20_000);
