/**
 * Hooks, variables and access of an import (design D7, D12 and D19; tasks 3.8 to 3.12): the
 * importer's hook reads the application's data, hands a case back to the default with `next` and runs
 * as a child invocation of the package function; the package reads only its own variables, under the
 * importer's name for them; and the importer's access rule guards the import's function over HTTP.
 */
import { expect, test } from "bun:test";
import { createInspectableObservabilityHooks } from "relkit/engine";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp, load } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

test("an import's hooks, variables and access rules follow the importer", async () => {
  const root = await importingApp(await builtPackage());
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    root,
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, {
    projectRoot: root,
    fakes: "all",
    env: { MOYASAR_SECRET_KEY: "sk_test_4242" },
  } as never);
  try {
    const { payments } = await load<Record<string, Record<string, Target>>>(
      root,
      "src/services/payments/service.ts",
    );
    const charge = payments!["function:charge"]!;
    const english = await app.runtime.invoke(charge, { orderId: "o-1", amount: 5 } as never);
    // The hook read the application's data through the application's function.
    expect(english).toMatchObject({ email: "o-1@shop.example.com", line: "Payment for o-1" });
    // The package reads its own variable, which joined the application's environment.
    expect(english).toMatchObject({ key: "4242" });
    // The hook runs as a child invocation of the package function, named with the folder's name.
    const observability = createInspectableObservabilityHooks();
    await app.runtime.invoke(charge, { orderId: "o-3", amount: 5 } as never, {
      hooks: { observability },
    } as never);
    const spans = observability
      .read()
      .flatMap((event) => (event.type === "span.started" ? [event.record] : []))
      .filter((span) => span.name.startsWith("relkit.invoke."));
    const parent = spans.find((span) => span.functionId === "payments.charge");
    expect(spans.find((span) => span.functionId === "payments.getCustomer")).toMatchObject({
      traceId: parent?.traceId,
      parentSpanId: parent?.spanId,
    });
    const arabic = await app.runtime.invoke(charge, {
      orderId: "o-2",
      amount: 5,
      locale: "ar",
    } as never);
    expect(arabic).toMatchObject({ line: "دفعة o-2" });
    const refused = await app.http.post("/refunds", { json: { orderId: "o-1" } } as never);
    expect(refused.status).toBe(401);
  } finally {
    await app.close();
  }
}, 180_000);
