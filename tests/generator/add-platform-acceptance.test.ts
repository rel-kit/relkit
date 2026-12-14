/** Verifies grouped scaffolding through installed public creation/addition APIs. */
import { expect } from "bun:test";
import { join } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { createRegistrationPlan, type ApplicationGraph } from "relkit/graph";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import {
  project,
  add,
  linkDependencies,
  releaseVersion,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";
import { SCAFFOLD_DEPENDENCIES } from "../../packages/create-relkit/src/scaffold-catalog.ts";
import { registerAddCleanup, addTest as test } from "./add-acceptance-fixture.js";

registerAddCleanup();

test("route platform and singleton additions compile in every starter", async () => {
  for (const template of ["minimal", "api", "agent", "fullstack"] as const) {
    const root = await project(template);
    await add(root, ["route", "/users/:id/details", "--mode", "route"]);
    await add(root, ["middleware", "Request Log", "--path", "/users/*"]);
    await add(root, ["transform", "Trim Input"]);
    await add(root, ["database", "--driver", "sqlite", "--no-install"]);
    await add(root, ["auth", "--database-dialect", "sqlite", "--no-install"]);
    await linkDependencies(root);
    const result = await checkProject({ projectRoot: root });
    expect(withoutStarterExports(root, result.diagnostics)).toEqual([]);
    expect(await Bun.file(join(root, "src/routes/users/[id]/details/route.ts")).exists()).toBe(
      true,
    );
    const operation = JSON.parse(result.outputs.openapi).paths["/users/{id}/details"].get;
    expect(operation.responses).toEqual({
      default: { description: "Response returned by the route handler" },
    });
    expect(operation["x-relkit"]).not.toHaveProperty("functionId");
    // RelKit mounts the Better Auth service itself; the scaffold writes its Better Auth file.
    expect(await Bun.file(join(root, "src/routes/api/auth/[[...auth]]/route.ts")).exists()).toBe(
      false,
    );
    expect(await Bun.file(join(root, "src/services/auth/better-auth.ts")).text()).toContain(
      "betterAuth({",
    );
  }
}, 30_000);

test("database and auth-chained schemas compile for all Bun-native dialects", async () => {
  const requests: readonly (readonly string[])[][] = [
    ...(["sqlite", "postgres"] as const).map((driver) => [["database", "--driver", driver]]),
    ...(["sqlite", "postgresql"] as const).map((dialect) => [
      ["auth", "--database-dialect", dialect],
    ]),
    // add auth creates a sqlite or postgresql database only; on MySQL the database comes first.
    [
      ["database", "--driver", "mysql"],
      ["auth", "--database-dialect", "mysql"],
    ],
  ];
  for (const steps of requests) {
    const root = await project("minimal");
    for (const args of steps) await add(root, [...args, "--no-install"]);
    await linkDependencies(root);
    expect(
      withoutStarterExports(root, (await checkProject({ projectRoot: root })).diagnostics),
      steps.map((args) => args.join(" ")).join(", "),
    ).toEqual([]);
  }
}, 30_000);

test("inspector enables the bridge, installs the local UI and keeps the app compiling", async () => {
  const root = await project("minimal");
  await add(root, ["inspector", "--no-install"]);
  const config = await Bun.file(join(root, "relkit.config.ts")).text();
  expect(config).toContain("inspector: { enabled: true }");
  const manifest = await Bun.file(join(root, "package.json")).json();
  expect(manifest.devDependencies["@relkit/inspector"]).toBe(
    SCAFFOLD_DEPENDENCIES["@relkit/inspector"].version,
  );
  expect(manifest.dependencies).not.toHaveProperty("@relkit/inspector");
  expect(manifest.scripts.inspector).toBe("relkit inspector");
  await linkDependencies(root);
  expect(
    withoutStarterExports(root, (await checkProject({ projectRoot: root })).diagnostics),
  ).toEqual([]);
}, 30_000);

test("inspector never overwrites an authored opt-out", async () => {
  const root = await project("minimal");
  const path = join(root, "relkit.config.ts");
  const source = await Bun.file(path).text();
  await Bun.write(path, source.replace("  env,\n", "  env,\n  inspector: { enabled: false },\n"));
  const request = normalizeAddRequest(["inspector", "--no-install", "--project-root", root]);
  await expect(planAdd(request)).rejects.toMatchObject({ code: ADD_FAILURE_CODES.collision });
}, 30_000);
