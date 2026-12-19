/**
 * An import over HTTP (design D16; task 4.1): its owned middleware runs only where an application
 * middleware file mounts it by name, with the import's names, variable and props, once per mount; and
 * its functions are served only by the application's route files, as ordinary routes listed in OpenAPI.
 * The server is the generated plan and manifest on Hono, in process, so no store is started.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRuntimeHandle, runWithRelkit } from "relkit/engine";
import { createRegistrationPlan } from "relkit/graph";
import { createApp, type RuntimeManifest } from "relkit/runtime-hono";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

/** The variable the package reads as `MOYASAR_SECRET_KEY`, which the mounted app renames. */
const PLAIN_ENV = { MOYASAR_SECRET_KEY: "sk_test_4242" };
const RENAMED_ENV = { MOYASAR_LIVE_KEY: "sk_live_4242" };

/** The application's files that mount the import's middleware twice and serve its `status`. */
const MOUNTS: Readonly<Record<string, string>> = {
  "src/routes/middleware/every.middleware.ts": `import { defineMiddleware } from "relkit/routes";

export const every = defineMiddleware("*", "payments.verifySignature");
`,
  "src/routes/middleware/signed.middleware.ts": `import { defineMiddleware } from "relkit/routes";

export const signed = defineMiddleware("/payments/*", "payments.verifySignature");
`,
  "src/routes/payments/status/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "payments.status" });
`,
};

/** Reads a generated file of a project. */
async function generated<T>(root: string, file: string): Promise<T> {
  return JSON.parse(await readFile(join(root, ".relkit/generated", file), "utf8")) as T;
}

/** Serves a prepared application's generated plan and manifest; requests run under its handle. */
async function serve(root: string, env: Readonly<Record<string, string>>) {
  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    root,
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
    env,
  });
  const { runtimeManifest } = await load<{ runtimeManifest: RuntimeManifest }>(
    root,
    ".relkit/generated/runtime.manifest.ts",
  );
  const targets = (runtimeManifest as { readonly targets: Readonly<Record<string, Target>> })
    .targets;
  const invoke = (functionId: string, input: unknown) =>
    app.runtime.invoke(targets[functionId]!, input as never);
  const hono = createApp({
    plan: createRegistrationPlan(await generated(root, "application.graph.json")),
    manifest: runtimeManifest,
    engine: { invoke: (invocation) => invoke(invocation.functionId, invocation.input) },
    middlewareContext: ({ signal }) =>
      ({
        signal,
        env,
        auth: { getSession: () => Promise.resolve(null) },
        log: { trace() {}, debug() {}, info() {}, warn() {}, error() {} },
      }) as never,
  });
  const handle = createRuntimeHandle({ services: {}, invoke });
  const request = (path: string, signature?: string) =>
    runWithRelkit(handle, () =>
      hono.request(path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(signature === undefined ? {} : { "x-signature": signature }),
        },
        body: JSON.stringify({ orderId: "o-1" }),
      }),
    );
  return { request, close: () => app.close() };
}

test("an import's middleware runs where a file mounts it, and its function where a route names it", async () => {
  const packageRoot = await builtPackage();

  // Nothing names the import: no route serves it and its middleware runs for no request.
  const plain = await importingApp(packageRoot);
  const checked = await cli(plain, "check");
  expect(checked.code, checked.output).toBe(0);
  expect(checked.output).not.toContain("verifySignature");
  const preparedPlain = await cli(plain, "dev", "--prepare");
  expect(preparedPlain.code, preparedPlain.output).toBe(0);
  const plainOpenApi = await generated<{ readonly paths: object }>(plain, "openapi.json");
  expect(Object.keys(plainOpenApi.paths).filter((path) => path.startsWith("/payments"))).toEqual(
    [],
  );
  const unmounted = await serve(plain, PLAIN_ENV);
  try {
    const response = await unmounted.request("/payments/status", "4242");
    expect(response.status).toBe(404);
    expect(response.headers.get("x-moyasar")).toBeNull();
  } finally {
    await unmounted.close();
  }

  // Mounted at `*` and at `/payments/*`, served by a route file, with the secret renamed.
  const root = await importingApp(packageRoot);
  const service = join(root, "src/services/payments/service.ts");
  await writeFile(
    service,
    (await readFile(service, "utf8"))
      .replace(
        'import { importService } from "relkit/services";',
        'import { envVar } from "relkit/config";\nimport { importService } from "relkit/services";',
      )
      .replace(
        "importService(moyasar, {",
        'importService(moyasar, {\n  env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_LIVE_KEY") },',
      ),
  );
  for (const [path, text] of Object.entries(MOUNTS)) {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), text);
  }
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = await generated<{
    readonly nodes: readonly Readonly<Record<string, unknown>>[];
  }>(root, "application.graph.json");
  // Each mount is ordinary middleware with its own ID; the route is named from its path.
  expect(
    graph.nodes
      .filter((node) => node["kind"] === "middleware" && node["target"] !== undefined)
      .map((node) => [node["id"], node["path"], node["target"]]),
  ).toEqual([
    ["every", "*", "payments.verifySignature"],
    ["signed", "/payments/*", "payments.verifySignature"],
  ]);
  expect(graph.nodes.map((node) => node["id"])).toContain("route.post.payments.status");
  const openApi = await generated<{ readonly paths: Readonly<Record<string, unknown>> }>(
    root,
    "openapi.json",
  );
  expect(openApi.paths["/payments/status"]).toMatchSnapshot();

  // The registry types the mount's name from the import.
  expect(await readFile(join(root, ".relkit/generated/context-registry.d.ts"), "utf8")).toContain(
    '"payments.verifySignature"',
  );

  const server = await serve(root, RENAMED_ENV);
  try {
    // The import's middleware reads its renamed variable under the package's name, and refuses.
    expect((await server.request("/payments/status")).status).toBe(401);
    // Both mounts match `/payments/status`, so it runs twice; it calls the package's `status` by
    // the package's name and reads the importer's props (the default currency).
    const served = await server.request("/payments/status", "4242");
    expect(served.status).toBe(200);
    expect(await served.json()).toEqual({ currency: "SAR", key: "4242" });
    expect(served.headers.get("x-moyasar")).toBe("SAR:4242, SAR:4242");
    // `*` alone matches every other route.
    const other = await server.request("/refunds", "4242");
    expect(other.headers.get("x-moyasar")).toBe("SAR:4242");
  } finally {
    await server.close();
  }
}, 240_000);
