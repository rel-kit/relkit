/** Retains original validation assertions for add-transaction, registered by the owning suite. */
import { expect, spyOn } from "bun:test";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { formatDiagnostics } from "relkit/diagnostics";
import { ADD_FAILURE_CODES, applyScaffoldPlan } from "../../packages/cli/src/scaffolding/index.ts";
import { createPlan, withRoot } from "./add-transaction.fixture.js";
export async function case1Validation() {
  await withRoot(async (root) => {
    const bin = join(root, "node_modules/.bin/relkit");
    await mkdir(join(root, "node_modules/.bin"), { recursive: true });
    await writeFile(
      bin,
      `#!/usr/bin/env bun\nconsole.log("project CLI used");\nprocess.exit(17);\n`,
    );
    await chmod(bin, 0o755);
    const globalCli = spyOn(Bun, "which").mockReturnValue(join(root, "unrelated-global-relkit"));
    try {
      await expect(applyScaffoldPlan(createPlan(root, {}))).rejects.toMatchObject({
        code: ADD_FAILURE_CODES.validation,
        message: expect.stringMatching(/so the changes were not kept\.\nproject CLI used$/u),
      });
    } finally {
      globalCli.mockRestore();
    }
  });
}

export async function case3Validation() {
  await withRoot(async (root) => {
    const plan = createPlan(root, {
      operations: [
        { path: "src/value.ts", action: "create", content: "export const value = 1;\n" },
      ],
    });
    await expect(
      applyScaffoldPlan(plan, {
        commandRunner: async () => ({ exitCode: 1, stderr: "bad check" }),
      }),
    ).rejects.toMatchObject({ code: ADD_FAILURE_CODES.validation });
    expect(await Bun.file(join(root, "src/value.ts")).exists()).toBeFalse();

    const result = await applyScaffoldPlan(plan, {
      commandRunner: async () => ({ exitCode: 0 }),
      relkitExecutable: "relkit",
    });
    expect(result).toMatchObject({
      createdFiles: ["src/value.ts"],
      verification: { status: "passed" },
    });
  });
}

export async function case4Validation() {
  await withRoot(async (root) => {
    const plan = createPlan(root, {
      install: false,
      dependencies: { "missing-package": "1.0.0" },
      operations: [{ path: "src/value.ts", action: "create", content: "export {};\n" }],
      nextSteps: ["relkit db migrate create"],
    });
    const result = await applyScaffoldPlan(plan, {
      commandRunner: async () => {
        throw new Error("runner must not be called");
      },
    });
    expect(result.verification.status).toBe("skipped");
    expect(result.nextSteps).toEqual(["bun install", "relkit db migrate create", "bun run check"]);
  });
}

/** The tables a new service brings have no migration yet, and the plan's next step creates one. */
export async function case6PendingMigration() {
  await withRoot(async (root) => {
    const pending = {
      code: "RELKIT_DB_MIGRATION_PENDING",
      severity: "error",
      message: "The notifications service needs the table notifications_items.",
      file: "src/services/database/service.ts",
      line: 10,
      column: 25,
    } as const;
    const unrelated = { code: "TS2322", severity: "error", message: "Not assignable." } as const;
    const warning = {
      code: "RELKIT_ID_FORMAT",
      severity: "warning",
      message: "Two words.",
    } as const;
    const plan = createPlan(root, {
      operations: [{ path: "src/value.ts", action: "create", content: "export {};\n" }],
      nextSteps: ["relkit db migrate create", "relkit db migrate up"],
    });
    const failing = (...found: Parameters<typeof formatDiagnostics>[0][number][]) => ({
      commandRunner: async () => ({ exitCode: 1, stderr: formatDiagnostics(found) }),
      relkitExecutable: "relkit",
    });
    const refused = { code: ADD_FAILURE_CODES.validation };

    await expect(applyScaffoldPlan(plan, failing(pending, unrelated))).rejects.toMatchObject(
      refused,
    );
    await expect(applyScaffoldPlan(plan, failing(warning))).rejects.toMatchObject(refused);
    // A plan that brings no tables does not pass over an older pending migration.
    await expect(
      applyScaffoldPlan({ ...plan, nextSteps: [] }, failing(pending)),
    ).rejects.toMatchObject(refused);
    expect(await Bun.file(join(root, "src/value.ts")).exists()).toBeFalse();

    const result = await applyScaffoldPlan(plan, failing(pending, warning));
    expect(result.verification).toMatchObject({ status: "skipped", command: "bun run check" });
    expect(result.nextSteps).toEqual([...plan.nextSteps, "bun run check"]);
    expect(await Bun.file(join(root, "src/value.ts")).exists()).toBeTrue();
  });
}

/** The auth entities are generated after `relkit add auth` wrote the config they come from. */
export async function case7PendingAuthEntities() {
  await withRoot(async (root) => {
    // The check stops at this one before it looks at anything else, and prints it without a severity.
    const stale =
      "RELKIT_AUTH_ENTITIES_STALE: better-auth.ts and auth.entities.ts differ.\nMissing: AuthUser\nRun: relkit auth generate\n  next: Run `relkit auth generate`.";
    const plan = createPlan(root, {
      operations: [{ path: "src/value.ts", action: "create", content: "export {};\n" }],
      nextSteps: ["relkit auth generate"],
    });
    const failing = (stderr: string) => ({
      commandRunner: async () => ({ exitCode: 1, stderr }),
      relkitExecutable: "relkit",
    });
    const refused = { code: ADD_FAILURE_CODES.validation };

    await expect(
      applyScaffoldPlan(plan, failing("RELKIT_AUTH_CONFIG_INVALID: No Better Auth config.")),
    ).rejects.toMatchObject(refused);
    // Each next step answers its own code only.
    for (const nextSteps of [[], ["relkit db migrate create"]])
      await expect(applyScaffoldPlan({ ...plan, nextSteps }, failing(stale))).rejects.toMatchObject(
        refused,
      );

    const result = await applyScaffoldPlan(plan, failing(stale));
    expect(result.verification).toMatchObject({
      status: "skipped",
      reason: "The auth entities are not generated yet.",
    });
    expect(result.nextSteps).toEqual(["relkit auth generate", "bun run check"]);
    expect(await Bun.file(join(root, "src/value.ts")).exists()).toBeTrue();
  });
}
