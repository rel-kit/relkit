/** Verifies grouped scaffolding through installed public creation/addition APIs. */
import { expect } from "bun:test";
import { join } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import { project, add, linkDependencies } from "./add-acceptance-fixture.js";
import { registerAddCleanup, addTest as test } from "./add-acceptance-fixture.js";

registerAddCleanup();

test("reused entries keep the configuration and docker() is refused", async () => {
  const root = await project("minimal");
  await add(root, ["service", "Orders", "--full"]);
  for (const args of [
    ["cache", "Lookup", "--service", "orders", "--profile", "default"],
    ["cache", "Lookup", "--service", "orders", "--provider", "redis"],
    ["bucket", "Uploads", "--service", "orders", "--profile", "default"],
  ]) {
    const plan = await planAdd(normalizeAddRequest([...args, "--project-root", root]));
    expect(plan.profiles).toEqual([]);
    expect(plan.warnings.some((warning) => warning.code === "docker-required")).toBe(false);
    expect(plan.operations.some((operation) => operation.path === "relkit.config.ts")).toBe(false);
  }
  await expect(
    planAdd(
      normalizeAddRequest([
        "cache",
        "Remote",
        "--service",
        "orders",
        "--provider",
        "redis",
        "--source",
        "docker",
        "--project-root",
        root,
      ]),
    ),
  ).rejects.toMatchObject({ code: ADD_FAILURE_CODES.usage });
  await add(root, ["service", "Billing", "--full"]);
  await linkDependencies(root);
  expect((await checkProject({ projectRoot: root })).diagnostics).toEqual([]);
});
