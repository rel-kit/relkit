/** What a failed creation publishes and prints. */
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { failureOf } from "relkit/diagnostics/failure";
import { expect, test } from "vitest";
import { formatCreateWarning } from "../src/create-help.js";
import { generationError } from "../src/generate-process.js";

const binary = resolve(import.meta.dirname, "../src/bin.ts");

function create(args: readonly string[], cwd: string) {
  return spawnSync("bun", [binary, ...args], { cwd, encoding: "utf8", timeout: 30_000 });
}

test("a native error is what was found, not the code", () => {
  const native = Object.assign(new Error("EACCES: permission denied, mkdir '/x'"), {
    code: "EACCES",
    syscall: "mkdir",
    path: "/x",
  });
  const error = generationError(native, "RELKIT_CREATE_FAILED");
  expect(error.code).toBe("RELKIT_CREATE_FAILED");
  expect(failureOf(error)).toMatchObject({
    causes: [{ code: "RELKIT_FILE_ACCESS", found: "EACCES" }],
  });
});

test("a folder left behind is named, a removed one is not", () => {
  const cleanup = { temporaryPath: "/tmp/app.tmp" };
  const left = generationError(new Error("boom"), "RELKIT_CREATE_FAILED", {
    ...cleanup,
    removed: false,
  });
  expect(left.message).toContain("The temporary folder /tmp/app.tmp was left behind.");
  const removed = generationError(new Error("boom"), "RELKIT_CREATE_FAILED", {
    ...cleanup,
    removed: true,
  });
  expect(removed.message).toBe("boom");
});

test("a usage error prints once, and as one document with --json", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "relkit-create-failure-"));
  try {
    const text = create(["demo", "--nope"], cwd);
    expect(text.status).toBe(2);
    expect(text.stderr).toContain("RELKIT_CREATE_USAGE: Unknown create option: --nope");
    expect(text.stderr).toContain("  docs: ");
    expect(text.stderr).not.toContain("Project creation failed.");
    const json = create(["demo", "--nope", "--json"], cwd);
    expect(json.stderr).toBe("");
    expect(JSON.parse(json.stdout)).toMatchObject({ error: { code: "RELKIT_CREATE_USAGE" } });
    expect(create(["--verbose", "--json"], cwd).stdout).toContain("The project needs a name");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("a warning says it is one", () => {
  const text = formatCreateWarning({
    code: "RELKIT_CREATE_UNTESTED",
    message: "This combination is not tested.",
    docs: "https://relkit.dev/docs/errors/relkit-create-untested",
  } as Parameters<typeof formatCreateWarning>[0]);
  expect(text.startsWith("warning RELKIT_CREATE_UNTESTED: This combination is not tested.\n")).toBe(
    true,
  );
});
