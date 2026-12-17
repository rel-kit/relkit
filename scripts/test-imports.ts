/**
 * Runs the exported-service tests in one `bun test` process: the library builds
 * (`tests/compiler/library-build*.test.ts`) and the imports (`tests/integration/imported-service*.test.ts`),
 * so state they share in one process is exercised together. Each file is passed as an explicit `./`
 * path. A bare filter (`bun test tests/integration/imported-service`) makes Bun scan the whole checkout
 * and keep a directory handle open for each folder it visits, about 8,700 here; on macOS a process past
 * about 10,240 open handles can no longer start a child (exit 1, no output), so the CLI's evaluator
 * fails with `RELKIT_EVALUATOR_PROTOCOL_INVALID`.
 */
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

/** The test files of both sets, sorted, as `./` paths. */
export function testFiles(): string[] {
  return globSync(
    ["tests/compiler/library-build*.test.ts", "tests/integration/imported-service*.test.ts"],
    { cwd: root },
  )
    .map((file) => `./${file}`)
    .sort();
}

if (import.meta.main) {
  const run = spawnSync(process.execPath, ["test", "--timeout", "60000", ...testFiles()], {
    cwd: root,
    stdio: "inherit",
  });
  process.exitCode = run.status ?? 1;
}
