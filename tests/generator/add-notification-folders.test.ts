/** Verifies the folders `relkit add notification` takes for its service, and those it refuses. */
import { expect } from "bun:test";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import {
  add,
  linkDependencies,
  project,
  registerAddCleanup,
  addTest as test,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const SHIPPED = ["notification", "Order Shipped", "--service", "hello"] as const;
const AUTH = ["auth", "--database-dialect", "sqlite", "--no-install"] as const;

test("an application with its services right under src gets the service there", async () => {
  const root = await project("minimal");
  await rename(join(root, "src/services/hello"), join(root, "src/hello"));
  await rm(join(root, "src/services"), { recursive: true });
  const starter = join(root, "tests/unit/hello.function.test.ts");
  const source = await readFile(starter, "utf8");
  await writeFile(starter, source.replaceAll("@app/services/", "@app/"));
  await add(root, AUTH);
  const { createdFiles } = await add(root, SHIPPED);
  expect(createdFiles).toContain("src/notifications/service.ts");
  expect(createdFiles).toContain("src/hello/notifications/order-shipped.notification.ts");
  expect(createdFiles).toContain("src/routes/notifications/seen/route.ts");

  await linkDependencies(root);
  const { diagnostics } = await checkProject({ projectRoot: root });
  const found = withoutStarterExports(root, diagnostics);
  expect(found.filter(({ severity }) => severity !== "info")).toEqual([]);
}, 60_000);

test("a folder of the application's own layout is refused before anything is planned", () => {
  for (const folder of ["routes", "Platform", "services"])
    expect(() => normalizeAddRequest([...SHIPPED, "--service-folder", folder])).toThrow(
      expect.objectContaining({
        code: ADD_FAILURE_CODES.usage,
        message: expect.stringContaining(`src/${folder.toLowerCase()}`),
      }),
    );
});

test("a route file in the way names the flag that avoids it", async () => {
  const root = await project("api");
  await add(root, AUTH);
  const path = "src/routes/notifications/seen/route.ts";
  await mkdir(join(root, "src/routes/notifications/seen"), { recursive: true });
  await writeFile(join(root, path), "export {};\n");
  const request = (...rest: readonly string[]) =>
    planAdd(normalizeAddRequest([...SHIPPED, ...rest, "--project-root", root]));
  await expect(request()).rejects.toMatchObject({
    code: ADD_FAILURE_CODES.collision,
    message: expect.stringMatching(/seen\/route\.ts already exists.*--service-folder <name>/),
  });
  const { operations } = await request("--service-folder", "alerts");
  expect(operations.map((operation) => operation.path)).toContain(
    "src/routes/alerts/seen/route.ts",
  );
  expect(await readFile(join(root, path), "utf8")).toBe("export {};\n");
});
