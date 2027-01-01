/**
 * What a seeded development check worker evaluates again (design D6 of `fast-start-and-build`): a
 * file whose content changed since the seed, found again on each check, while a file whose bytes
 * did not change is never reported, even when it was saved again.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../../src/cache/cache-hash.js";
import { acceptSeed, seedChanges } from "../../src/commands/dev-check-seed.js";

test("a seeded worker re-evaluates changed content only", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-seed-"));
  try {
    const file = join(root, "helper.ts");
    await writeFile(file, "export const a = 1;\n");
    const { baseline } = acceptSeed({
      projectRoot: root,
      modules: [],
      watch: [],
      hashes: [`helper.ts ${sha256("export const a = 1;\n")}`],
    });
    expect(seedChanges(baseline, [])).toEqual([]);

    const later = new Date(Date.now() + 5_000);
    await utimes(file, later, later);
    expect(seedChanges(baseline, [])).toEqual([]);

    await writeFile(file, "export const a = 22;\n");
    expect(seedChanges(baseline, [])).toEqual(["helper.ts"]);
    expect(seedChanges(baseline, [])).toEqual([]);

    // A module the seed never had is evaluated once, whichever way its path is written.
    await writeFile(join(root, "added.ts"), "export const b = 1;\n");
    expect(seedChanges(baseline, ["added.ts"])).toEqual(["added.ts"]);
    expect(seedChanges(baseline, [join(root, "added.ts")])).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
