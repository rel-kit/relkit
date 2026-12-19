/**
 * An imported service's tables in a started server (design D13; task 5.5), on SQLite and, with
 * `RELKIT_TEST_POSTGRES_URL`, on Postgres: after `relkit db migrate create` and `up`, the built
 * server binds the import to the application's database service, the package writes its prefixed
 * table over HTTP and the application reads it, while the application's own `payments` table stays
 * empty. An application without a database service for the import fails `relkit check` with the
 * import's requirement.
 */
import { afterEach, expect, test } from "bun:test";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { count, DIALECTS, migrate } from "./imported-service-dialects.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  stop = undefined;
});

/** The application's routes: its own register, and the import's record. */
const ROUTES: Readonly<Record<string, string>> = {
  "src/routes/register/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "shop.register" });
`,
  "src/routes/record/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "payments.record" });
`,
};

for (const dialect of DIALECTS) {
  test(`${dialect.name}: the started server serves the import from its prefixed tables`, async () => {
    const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
    for (const [path, text] of Object.entries(ROUTES)) {
      await Bun.write(join(root, path), text);
    }
    const env = await dialect.prepare(root);
    for (const args of [["create", "--name", "all"], ["up"]]) {
      const ran = await migrate(root, env, ...args);
      expect(ran.code, ran.output).toBe(0);
    }
    const built = await buildProject({ projectRoot: root });
    expect(built.ok, JSON.stringify(built)).toBe(true);
    const started = await startProject({
      projectRoot: root,
      port: 0,
      healthTimeoutMs: 30_000,
      environment: { NODE_ENV: "production", ...env },
    });
    stop = () => started.stop();
    const call = async (method: string, path: string, body?: object) => {
      const response = await fetch(`http://127.0.0.1:${started.port}${path}`, {
        method,
        headers: { "content-type": "application/json", origin: `http://127.0.0.1:${started.port}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: (await response.json()) as unknown };
    };
    expect(
      await call("POST", "/register", { orderId: "o-1", email: "buyer@shop.example.com" }),
    ).toEqual({
      status: 200,
      body: { id: 1 },
    });
    // The package's function asks the application's hook for the customer, and writes its table.
    expect(await call("POST", "/record", { orderId: "o-1", amount: 5 })).toEqual({
      status: 200,
      body: { id: 1, email: "buyer@shop.example.com" },
    });
    expect(await call("GET", "/report")).toEqual({
      status: 200,
      body: { orders: ["o-1"], total: 5 },
    });
    expect(await count(dialect, root, "payments_payments")).toBe(1);
    expect(await count(dialect, root, "payments")).toBe(0);
  }, 300_000);
}

test("an import with entities needs a database service", async () => {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  // The application keeps its database entry but registers no database service.
  for (const folder of ["src/services/database", "src/services/shop", "src/routes/report"])
    await rm(join(root, folder), { recursive: true });
  await writeFile(
    join(root, "src/services/payments/service.ts"),
    `import { moyasar } from "@acme/moyasar";
import { importService } from "relkit/services";

export const payments = importService(moyasar, {
  hooks: { customerOf: { handler: async () => ({ email: "buyer@shop.example.com" }) } },
});
`,
  );
  const record = "src/routes/record/route.ts";
  await Bun.write(join(root, record), ROUTES[record]!);
  const checked = await cli(root, "check");
  expect(checked.code).not.toBe(0);
  expect(checked.output).toContain("RELKIT_SERVICE_IMPORT_REQUIREMENT");
  expect(checked.output).toContain(
    "The import payments (@acme/moyasar) needs a database service on sqlite or postgres or mysql, and the application has none.",
  );
}, 300_000);
