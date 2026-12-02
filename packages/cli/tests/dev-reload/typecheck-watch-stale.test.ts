/**
 * A file saved during the type checker's first pass is still checked, without a cold pass while
 * the first saves reload: a file saved again after that pass is left to the running checker, and
 * for a file saved only during it the checker is started again once no pass has run for a quiet
 * interval. The checker here is a stand-in `tsgo` that records each start and ends its first pass
 * after 400 ms.
 */
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "bun:test";
import { Effect } from "effect";
import { acquireTypecheckWatch } from "../../src/dev-reload/typecheck-watch.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";
import type { DevLogEvent } from "../../src/commands/dev.types.js";

const FIRST_PASS_MS = 400;

let root: string | undefined;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
});

/**
 * Creates a project whose checker is the stand-in.
 * @returns The project root.
 */
function project(): string {
  const dir = mkdtempSync(join(tmpdir(), "relkit-typecheck-stale-watch-"));
  writeFileSync(join(dir, "tsconfig.json"), "{}\n");
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src/a.ts"), "export const a = 0;\n");
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  const checker = join(dir, "node_modules/.bin/tsgo");
  writeFileSync(
    checker,
    `#!/usr/bin/env node
require("node:fs").appendFileSync(${JSON.stringify(join(dir, "starts"))}, "start\\n");
console.log("12:00:00 AM - Starting compilation in watch mode...");
setTimeout(() => console.log("12:00:00 AM - Found 0 errors. Watching for file changes."), ${FIRST_PASS_MS});
setInterval(() => undefined, 1000);
`,
  );
  chmodSync(checker, 0o755);
  return dir;
}

/** Number of times the checker was started. */
function starts(dir: string): number {
  try {
    return readFileSync(join(dir, "starts"), "utf8").trim().split("\n").length;
  } catch {
    return 0;
  }
}

/** Saves the project's source file. */
function save(dir: string, revision: number): void {
  writeFileSync(join(dir, "src/a.ts"), `export const a = ${revision};\n`);
}

/**
 * Runs the watch while a script of saves runs.
 * @param dir - Project root.
 * @param body - Saves and observations, run while the watch is held.
 * @returns The session log.
 */
async function withWatch(
  dir: string,
  body: () => Promise<void>,
): Promise<readonly DevLogEvent[]> {
  const records: DevLogEvent[] = [];
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* acquireTypecheckWatch(dir, (record) => records.push(record));
        yield* Effect.promise(body);
      }),
    ).pipe(Effect.provide(cleanupLayer)),
  );
  return records;
}

const passes = (records: readonly DevLogEvent[]) =>
  records.filter((record) => record.event === "dev.typecheck.passed").length;

test("a file saved during the first pass and again after it starts no new checker", async () => {
  root = project();
  const dir = root;
  const records = await withWatch(dir, async () => {
    // The benchmark's shape: a save 150 ms after start, then a save every 150 ms.
    for (let revision = 1; revision <= 12; revision += 1) {
      await Bun.sleep(150);
      save(dir, revision);
    }
    await Bun.sleep(3_000);
  });
  expect(starts(dir)).toBe(1);
  // The first pass read the file before its last save, so it is not reported.
  expect(passes(records)).toBe(0);
}, 15_000);

test("a file saved only during the first pass is checked by a new checker once saves are quiet", async () => {
  root = project();
  const dir = root;
  let beforeQuiet = 0;
  const records = await withWatch(dir, async () => {
    await Bun.sleep(150);
    save(dir, 1);
    // The first pass has ended; the quiet interval has not.
    await Bun.sleep(FIRST_PASS_MS + 1_000);
    beforeQuiet = starts(dir);
    await Bun.sleep(2_500);
  });
  expect(beforeQuiet).toBe(1);
  expect(starts(dir)).toBe(2);
  expect(passes(records)).toBe(1);
}, 15_000);
