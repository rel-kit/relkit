/**
 * Checks the release gate of a major version (D10 of `release-1-0`): a pending major changeset is
 * refused without a gate record, refused when package code changed after the record was written,
 * and accepted with a record whose hash matches the published packages' sources.
 */
import { afterEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GATE_RECORD, releaseGateProblems, sourceHash } from "../../scripts/release-gate.ts";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** A repository with one published package, one private package and a pending major changeset. */
async function repository(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-release-gate-"));
  roots.push(root);
  const write = async (path: string, text: string) => {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), text);
  };
  await write("packages/relkit/package.json", '{ "name": "relkit", "version": "0.14.0" }\n');
  await write("packages/relkit/src/index.ts", "export const answer = 42;\n");
  await write("packages/relkit/tests/index.test.ts", "// not published\n");
  await write("packages/internal/package.json", '{ "name": "internal", "private": true }\n');
  await write("packages/internal/src/index.ts", "export const inside = 1;\n");
  await write(".changeset/release.md", '---\n"relkit": major\n---\n\nNew: RelKit 1.0.\n');
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  return root;
}

/** Writes a complete gate record with the given hash. */
async function record(root: string, hash: string): Promise<void> {
  const value = {
    version: "1.0.0",
    candidate: "0123456789abcdef0123456789abcdef01234567",
    runs: { nightly: "https://example.test/nightly", canary: "https://example.test/canary" },
    measurement: "docs/evidence/measurement.json",
    sourceHash: hash,
  };
  await writeFile(join(root, GATE_RECORD), `${JSON.stringify(value, null, 2)}\n`);
}

test("a major changeset without a gate record is refused", async () => {
  const root = await repository();
  expect(releaseGateProblems(root)).toEqual([
    `release.md bumps the fixed group by a major, and ${GATE_RECORD} does not exist. Run the release gate on the candidate and commit its record (design D10).`,
  ]);
});

test("package code changed after the record is refused and names the record", async () => {
  const root = await repository();
  await record(root, sourceHash(root));
  await writeFile(join(root, "packages/relkit/src/index.ts"), "export const answer = 43;\n");
  const problems = releaseGateProblems(root);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toStartWith(`${GATE_RECORD} was written for other package sources`);
  expect(problems[0]).toContain("package code changed after the gate passed");
});

test("a valid record passes, and tests and private packages do not change the hash", async () => {
  const root = await repository();
  await record(root, sourceHash(root));
  expect(releaseGateProblems(root)).toEqual([]);
  await writeFile(join(root, "packages/relkit/tests/index.test.ts"), "// changed\n");
  await writeFile(join(root, "packages/internal/src/index.ts"), "export const inside = 2;\n");
  expect(releaseGateProblems(root)).toEqual([]);
});
