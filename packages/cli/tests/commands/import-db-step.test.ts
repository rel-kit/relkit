/** A migration step that fails inside `add service --from --json` is in the document and on screen. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { dbStepEffect } from "../../src/imports/import-db-step.js";

test("a failed step is reported beside the command's own document", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-db-step-"));
  const failures: Failure[] = [];
  const context = {
    command: "add",
    args: [],
    json: true,
    cwd: root,
    signal: new AbortController().signal,
    log: () => undefined,
    reporter: {
      output: () => undefined,
      failure: (failure: Failure) => void failures.push(failure),
    },
  } as const;
  try {
    await writeFile(join(root, "package.json"), '{ "name": "app" }');
    const args = ["migrate", "create", "--name", "payments"];
    const { status, json } = await Effect.runPromise(dbStepEffect(args, context, root));

    expect(status).not.toBe(0);
    expect(failures).toHaveLength(1);
    expect(failures[0]!.message).not.toBe("");
    expect(json.error).toMatchObject({ code: failures[0]!.code });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 30_000);
