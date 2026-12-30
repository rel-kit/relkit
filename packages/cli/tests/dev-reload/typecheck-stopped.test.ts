/**
 * What the type checker beside `relkit dev` says when it cannot report the project's errors: it
 * ended by itself, or `tsconfig.json` has an error that belongs to no source file.
 */
import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import type { DevLogEvent } from "../../src/commands/dev.types.js";
import { acquireTypecheckWatch } from "../../src/dev-reload/typecheck-watch.js";
import { cleanupLayer } from "../../src/services/cleanup.service.js";

let root: string | undefined;
afterEach(() => {
  if (root !== undefined) {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * Runs a stand-in checker until it logged something.
 * @param script - What the checker does.
 * @param afterwards - Milliseconds the watch stays open after the first record.
 * @returns The records, also those of its release.
 */
async function recordsOf(script: string, afterwards = 0): Promise<readonly DevLogEvent[]> {
  root = mkdtempSync(join(tmpdir(), "relkit-typecheck-stopped-"));
  const checker = join(root, "node_modules/.bin/tsgo");
  mkdirSync(join(root, "node_modules/.bin"), { recursive: true });
  writeFileSync(join(root, "tsconfig.json"), "{}\n");
  writeFileSync(checker, `#!/usr/bin/env node\n${script}\n`);
  chmodSync(checker, 0o755);
  const records: DevLogEvent[] = [];
  const watch = Effect.gen(function* () {
    yield* acquireTypecheckWatch(root!, (record) => records.push(record));
    yield* Effect.promise(async () => {
      while (records.length === 0) {
        await Bun.sleep(10);
      }

      await Bun.sleep(afterwards);
    });
  });
  await Effect.runPromise(Effect.scoped(watch).pipe(Effect.provide(cleanupLayer)));

  return records;
}

test("a checker that crashes says so once, with its last words", async () => {
  const records = await recordsOf('console.error("out of memory"); process.exit(134);', 100);

  expect(records).toMatchObject([
    {
      level: "warn",
      event: "dev.typecheck.stopped",
      fields: {
        failure: {
          code: "RELKIT_DEV_TYPECHECK_STOPPED",
          message: "The TypeScript compiler exited with code 134.",
          output: { text: "out of memory" },
        },
      },
    },
  ]);
});

test("a checker that refuses its options names the option", async () => {
  const records = await recordsOf(`
console.log("error TS5023: Unknown compiler option 'nope'.");
process.exitCode = 1;`);

  expect(records).toMatchObject([
    {
      event: "dev.typecheck.stopped",
      fields: { failure: { output: { text: "error TS5023: Unknown compiler option 'nope'." } } },
    },
  ]);
});

test("an error without a file is reported, and a stopped checker is no failure", async () => {
  const records = await recordsOf(`
console.log("12:00:00 AM - Starting compilation in watch mode...");
console.log("error TS5023: Unknown compiler option 'nope'.");
console.log("12:00:00 AM - Found 1 error. Watching for file changes.");
setInterval(() => undefined, 1000);`);

  expect(records).toMatchObject([
    {
      event: "dev.typecheck.failed",
      fields: {
        errors: 1,
        diagnostics: [
          { code: "TS5023", severity: "error", message: "Unknown compiler option 'nope'." },
        ],
      },
    },
  ]);
});
