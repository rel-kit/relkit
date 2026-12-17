/**
 * `relkit env` with an import (design D12): the command lists and writes the variables an import adds
 * beside the application's own, under the name the importer reads each one by, as the check and
 * startup already do.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

test("relkit env lists an import's variables under the importer's names", async () => {
  const root = await importingApp(await builtPackage());
  await mkdir(join(root, "src/platform"), { recursive: true });
  await writeFile(
    join(root, "src/platform/env.ts"),
    `import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({ SHOP_NAME: envVar.string().default("Acme") });
`,
  );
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

  const listed = await cli(root, "env", "list");
  expect(listed.code, listed.output).toBe(0);
  expect(listed.output).toContain("SHOP_NAME: ");
  expect(listed.output).toContain("MOYASAR_LIVE_KEY: ");
  expect(listed.output).not.toContain("MOYASAR_SECRET_KEY");

  const example = await cli(root, "env", "example");
  expect(example.code, example.output).toBe(0);
  expect(example.output).toContain("SHOP_NAME=");
  expect(example.output).toContain("MOYASAR_LIVE_KEY=");
}, 180_000);

test("relkit env stops on a variable the application and an import share", async () => {
  const root = await importingApp(await builtPackage());
  await mkdir(join(root, "src/platform"), { recursive: true });
  await writeFile(
    join(root, "src/platform/env.ts"),
    `import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({ MOYASAR_SECRET_KEY: envVar.secret() });
`,
  );
  const listed = await cli(root, "env", "list");
  expect(listed.code).not.toBe(0);
  expect(listed.output).toContain(
    "RELKIT_SERVICE_IMPORT_CONFLICT: the environment contract: MOYASAR_SECRET_KEY belongs to both",
  );
}, 180_000);
