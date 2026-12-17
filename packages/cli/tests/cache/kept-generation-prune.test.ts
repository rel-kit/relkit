/**
 * Pruning of kept development generations (task 4.1 of `fast-start-and-build`): the newest by last
 * use stay, and so does any generation a recorded development stage still links, however old.
 */
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { pruneKept } from "../../src/commands/build-stage-reuse.js";
import { stageRecord } from "../../src/commands/build-stage-live.js";
import { fileSystemLayer } from "../../src/services/filesystem.service.js";

test("pruning keeps the newest generations and every one a stage links", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-kept-prune-"));
  try {
    const generations = join(root, ".relkit", "cache", "generation");
    const names = ["live", "old", "newer", "newest", "current"];
    for (const [age, name] of names.entries()) {
      await mkdir(join(generations, name, "server"), { recursive: true });
      const index = join(generations, name, "files.json");
      await writeFile(index, "{}\n");
      const at = new Date(Date.UTC(2026, 0, 1, 0, age));
      await utimes(index, at, at);
    }
    // The oldest generation is the one a running session's stage serves.
    const stage = join(root, ".relkit", "generated", ".dev-session", "generation-1");
    await mkdir(stage, { recursive: true });
    await symlink(join(generations, "live", "server"), join(stage, "server"));
    const record = stageRecord(join(generations, "live"), { published: stage, filled: stage });
    await mkdir(dirname(record.path), { recursive: true });
    await writeFile(record.path, record.text);
    // A record whose stage is gone keeps nothing.
    const gone = stageRecord(join(generations, "old"), {
      published: join(root, "gone"),
      filled: "",
    });
    await mkdir(dirname(gone.path), { recursive: true });
    await writeFile(gone.path, gone.text);

    await Effect.runPromise(
      pruneKept({ projectRoot: root, current: join(generations, "current") }).pipe(
        Effect.provide(fileSystemLayer),
      ),
    );

    expect((await readdir(generations)).sort()).toEqual(["current", "live", "newer", "newest"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
