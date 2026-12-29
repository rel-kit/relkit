/**
 * The imports of an application, as `relkit db migrate` binds them (design D15, Labs). Before the
 * chosen service's migrations open, each `src/services/<folder>/service.ts` that mounts a service
 * is loaded, and its import is bound to a database service as startup binds it, so the import's
 * prefixed tables are in the service's schema. An application without an import loads nothing more.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { namesMountingCall } from "../compiler/mounting-calls.js";
import { codedFailure } from "relkit/diagnostics/failure";
import { failWith } from "../cli-failure.js";
import { listOptionalFolder, readOptionalFile } from "../optional-files.js";
import { appModule } from "./application-modules.js";
import type { DatabaseTarget } from "./migrate-application.js";

/**
 * Binds the application's imports to its database services.
 * @param root - The application root.
 * @param application - The value `defineApp` returned.
 * @param services - The application's database services.
 * @returns Once each import is bound; at once without an import.
 * @throws CliFailureError `RELKIT_DB_CONFIG` when an import cannot be bound.
 * @experimental
 */
export async function bindMigrationImports(
  root: string,
  application: object,
  services: readonly DatabaseTarget[],
): Promise<void> {
  const files: { readonly file: string; readonly folder: string }[] = [];
  for (const base of [join(root, "src/services"), join(root, "src")]) {
    const entries = await listOptionalFolder(base);
    for (const entry of entries)
      if (entry.isDirectory())
        files.push({ file: join(base, entry.name, "service.ts"), folder: entry.name });
  }
  const sources = await Promise.all(
    files.map(async (item) => ({
      ...item,
      text: (await readOptionalFile(item.file)) ?? "",
    })),
  );
  const importing = sources.filter((item) => namesMountingCall(item.text));
  if (importing.length === 0) return;
  const relkit = await appModule(root, "relkit/services");
  const contracts = await appModule(root, "relkit/contracts");
  const imports = new Map<object, string>();
  for (const { file, folder } of importing) {
    const module = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    for (const value of Object.values(module)) {
      if (value === null || typeof value !== "object") continue;
      const state = relkit.importStateOf(value) as object | undefined;
      if (state === undefined) continue;
      const name = contracts.camelCaseSegment(folder) as string;
      imports.set(state, name);
    }
  }
  const issues = relkit.bindApplicationDatabases(
    imports,
    application,
    Object.fromEntries(services.map((target) => [target.id, target.service])),
  ) as readonly { readonly code: string; readonly message: string }[];
  if (issues.length > 0) {
    throw failWith(
      {
        code: "RELKIT_DB_CONFIG",
        message: "The imported services cannot be connected to a database.",
        causes: issues.map((issue) => codedFailure(issue)),
      },
      2,
    );
  }
}
