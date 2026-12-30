/** A migration step that fails inside `add service --from --json` is in the one document the command prints. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { reporterOf } from "../../src/cli-reporter.js";
import { dbStepEffect } from "../../src/imports/import-db-step.js";

test("a failed step is part of the command's own document", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-db-step-"));
  const failures: Failure[] = [];
  const context = {
    command: "add",
    args: [],
    json: true,
    cwd: root,
    signal: new AbortController().signal,
    log: () => undefined,
    reporter: reporterOf({
      output: () => undefined,
      failure: (failure: Failure) => void failures.push(failure),
    }),
  } as const;
  try {
    await writeFile(join(root, "package.json"), '{ "name": "app" }');
    const args = ["migrate", "create", "--name", "payments"];
    const { status, json } = await Effect.runPromise(dbStepEffect(args, context, root));

    expect(status).not.toBe(0);
    expect(failures).toEqual([]);
    expect(json.error).toMatchObject({
      code: expect.stringMatching(/^RELKIT_DB_/u),
      message: expect.any(String),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 30_000);
