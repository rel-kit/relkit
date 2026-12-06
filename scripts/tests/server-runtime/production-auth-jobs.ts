/** Combines the maintained auth sample and durable production probe only inside an owned fixture. */
import { strict as assert } from "node:assert";
import { cp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/**
 * Keeps the original auth environment while selecting Postgres jobs and copying the real task.
 * @param root - Private auth developer fixture, before its candidate installation and build.
 * @returns After copying unchanged probe descriptors and adding the explicit jobs selection.
 */
export async function prepareAuthJobs(root: string): Promise<void> {
  const source = resolve(import.meta.dirname, "production-app/src");
  for (const relativePath of ["services/probe", "routes/run"]) {
    await cp(join(source, relativePath), join(root, "src", relativePath), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
  }
  // Jobs run on Postgres as the entry `default`; the auth tables stay on SQLite as `auth`.
  const path = join(root, "relkit.config.ts");
  const config = await readFile(path, "utf8");
  const entry = "database: { default: sqlite() },";
  assert(config.includes(entry), "examples/auth declares database: { default: sqlite() }");
  await writeFile(
    path,
    'import { postgres } from "@relkit/postgres";\n' +
      config.replace(entry, "database: { default: postgres(), auth: sqlite() },"),
  );
  const service = join(root, "src/services/database/service.ts");
  const declared = await readFile(service, "utf8");
  assert(declared.includes("defineDatabase({ entities:"));
  await writeFile(
    service,
    declared.replace(
      "defineDatabase({ entities:",
      'defineDatabase({ connection: "auth", entities:',
    ),
  );
}
