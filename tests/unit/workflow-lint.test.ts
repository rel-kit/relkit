/** The workflow checks run only the pinned releases. */
import { expect, test } from "bun:test";
import { TOOLS, verifyArchive } from "../../scripts/workflow-lint.ts";

test("every platform has a pinned archive with its own checksum", () => {
  const archives = TOOLS.flatMap((tool) => Object.values(tool.archives));
  for (const tool of TOOLS)
    expect(Object.keys(tool.archives).sort()).toEqual(["darwin-arm64", "linux-arm64", "linux-x64"]);
  for (const { url, sha256 } of archives) {
    expect(url).toMatch(
      /^https:\/\/github\.com\/[\w-]+\/\w+\/releases\/download\/v\d+\.\d+\.\d+\//u,
    );
    expect(sha256).toMatch(/^[a-f0-9]{64}$/u);
  }
  expect(new Set(archives.map(({ sha256 }) => sha256)).size).toBe(archives.length);
});

test("an archive with other content is refused", () => {
  const archive = {
    url: "https://example.test/a",
    sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  };
  verifyArchive(new TextEncoder().encode("abc"), archive);
  expect(() => verifyArchive(new TextEncoder().encode("abd"), archive)).toThrow("has SHA-256");
});
