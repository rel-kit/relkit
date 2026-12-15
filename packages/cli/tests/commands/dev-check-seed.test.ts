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
import { acceptSeed, seedInvalidation } from "../../src/commands/dev-check-seed.js";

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
    expect(seedInvalidation(baseline)).toEqual([]);

    const later = new Date(Date.now() + 5_000);
    await utimes(file, later, later);
    expect(seedInvalidation(baseline)).toEqual([]);

    await writeFile(file, "export const a = 22;\n");
    expect(seedInvalidation(baseline)).toEqual(["helper.ts"]);
    expect(seedInvalidation(baseline)).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
