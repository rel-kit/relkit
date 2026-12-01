/** A run that waits on a promise that never settles inside an uninterruptible step still ends. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";

const helper = resolve(import.meta.dir, "../../scripts/process-deadline.ts");

test("the deadline ends a run that Effect.timeout cannot interrupt", () => {
  const script = [
    `import { Effect } from "effect";`,
    `import { exitAfterDeadline } from ${JSON.stringify(helper)};`,
    `exitAfterDeadline("journeys", 300);`,
    `const hang = Effect.promise(() => new Promise(() => { setInterval(() => {}, 1000); })).pipe(Effect.uninterruptible);`,
    `await Effect.runPromise(hang.pipe(Effect.timeout("100 millis")));`,
    `console.log("finished");`,
  ].join("\n");
  const started = Date.now();
  const result = Bun.spawnSync([process.execPath, "-e", script], {
    cwd: resolve(import.meta.dir, "../.."),
    timeout: 10_000,
  });
  expect(result.exitCode).toBe(1);
  expect(result.stdout.toString()).not.toContain("finished");
  expect(result.stderr.toString()).toContain("journeys did not finish within 0 s");
  expect(Date.now() - started).toBeLessThan(5_000);
});
