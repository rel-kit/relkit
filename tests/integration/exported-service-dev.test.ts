/**
 * An exported service in its own project (design D6, D7): after `relkit dev --prepare`, the generated
 * manifest loads `export.ts`, so one invocation reads the `dev` props with their defaults applied and
 * calls a `dev` hook and a hook's default; a hook with no development value fails with
 * `RELKIT_SERVICE_EXPORT_DEV_VALUE` when it is called. One test: the copied project is removed after
 * each test.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runCli } from "../../packages/cli/src/main.ts";
import { createTestApplication, type TestApplication } from "../../packages/testing/src/index.ts";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";

registerCommandCleanup();

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

test("dev props, a dev hook and a default run; a missing dev value fails", async () => {
  const root = await copyProject("tests/compiler/fixtures/exported-service-dev");
  const load = <T>(path: string): Promise<T> => import(pathToFileURL(join(root, path)).href);
  const output: string[] = [];
  const code = await runCli(["dev", "--prepare", "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  expect(code, output.join("\n")).toBe(0);
  const manifest = await readFile(join(root, ".relkit/generated/runtime.manifest.ts"), "utf8");
  expect(manifest).toContain('"../../src/services/moyasar/export.ts"');
  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, { projectRoot: root });
  try {
    const { createPayment } = await load<Record<string, Target>>(
      "src/services/moyasar/functions/create-payment.function.ts",
    );
    const { refund } = await load<Record<string, Target>>(
      "src/services/moyasar/functions/refund.function.ts",
    );
    expect(
      await app.runtime.invoke(createPayment!, { orderId: "o-1", amount: 5 } as never),
    ).toEqual({ email: "o-1@example.com", amount: "5 SAR", sandbox: true, note: "Thank you" });
    await expect(app.runtime.invoke(refund!, { orderId: "o-1" } as never)).rejects.toMatchObject({
      code: "RELKIT_SERVICE_EXPORT_DEV_VALUE",
    });
  } finally {
    await app.close();
  }
}, 120_000);
