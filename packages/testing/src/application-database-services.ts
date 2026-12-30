/**
 * Opens an application's `relkit/database` services for one test application: each on a fresh
 * test database of its entry's kind, with every table of its entities, closed with the
 * application. The default service is `context.database`; every service is in `context.databases`
 * under its id.
 */
import { getDescriptorIdentity } from "relkit/invocation";
import type { DescriptorAny } from "relkit/contracts";
import { issuesFailure } from "relkit/diagnostics/failure";
import { databaseEntryConnection } from "relkit/database/server";
import { bindPushEntries } from "relkit/engine";
import { bindApplicationDatabases, importsAmong } from "relkit/services";
import { createTestDatabase, type TestDatabaseKind } from "./test-database.js";
import type { TestServiceEntries } from "./application-services.types.js";

/** The open test databases of an application. */
export interface RelkitTestDatabases {
  /** `database` and `databases`, or nothing when the application has no such service. */
  readonly context: Readonly<Record<string, unknown>>;
  /** The default service's context, for auth. */
  readonly primary?: object;
  /** Closes every database once. */
  readonly close: () => Promise<void>;
}

/** The failure of imports that the application's services cannot be bound to. */
function bindingError(issues: readonly { readonly code: string; readonly message: string }[]) {
  const code = issues[0]?.code ?? "RELKIT_SERVICE_IMPORT_OPTION_INVALID";
  const failure = issuesFailure(code, issues);

  return Object.assign(new Error(failure.message), { code, failure });
}

/** Whether a service is a database service of `relkit/database`. */
const isRelkitDatabase = (service: DescriptorAny) => {
  const capability = (service as { capability?: { kind?: unknown; entities?: unknown } })
    .capability;
  return capability?.kind === "database" && Array.isArray(capability.entities);
};

/**
 * The kind of test database a service gets: its entry's, `sqlite` without one, with the server URL
 * of a MySQL entry.
 * @param service - The service.
 * @param entries - The application and its variables, when the harness has them.
 * @returns The kind and the entry's URL.
 * @throws Error for an entry kind with no test database yet.
 */
function kindOf(
  service: DescriptorAny,
  entries: TestServiceEntries | undefined,
): { readonly kind: TestDatabaseKind; readonly url?: string } {
  if (entries === undefined) return { kind: "sqlite" };
  const requested = (service as unknown as { capability: { connection?: string } }).capability
    .connection;
  let connection: { adapterId: string; url?: string } | undefined;
  try {
    connection = databaseEntryConnection(
      entries.application as never,
      requested,
      entries.values as never,
    );
  } catch {
    // A variable the test environment leaves unset does not change the entry's kind.
    connection = undefined;
  }
  const kind = connection?.adapterId ?? "sqlite";
  if (kind !== "sqlite" && kind !== "postgres" && kind !== "mysql" && kind !== "mongo")
    throw new Error(`@relkit/testing has no test database for a ${kind}() entry yet`);
  // A MySQL or MongoDB entry's URL names the server; the test database is a fresh one on it.
  return connection?.url === undefined ? { kind } : { kind, url: connection.url };
}

/**
 * Opens every `relkit/database` service of the application.
 * @param services - The application's service declarations.
 * @param entries - The application and its variables.
 * @returns The contexts and one close.
 */
export async function openRelkitTestDatabases(
  services: readonly DescriptorAny[],
  entries: TestServiceEntries | undefined,
): Promise<RelkitTestDatabases> {
  const declarations = services.filter(isRelkitDatabase);
  // An import's entities join the service it is bound to before that service opens.
  const imports = importsAmong(entries?.descriptors ?? []);
  const issues = bindApplicationDatabases(
    imports,
    entries?.application,
    Object.fromEntries(
      declarations.map((declaration) => [getDescriptorIdentity(declaration), declaration]),
    ),
  );
  if (issues.length > 0) throw bindingError(issues);
  bindPushEntries(imports, entries?.application);
  const opened: { id: string; context: object; close: () => Promise<void>; primary: boolean }[] =
    [];
  try {
    for (const declaration of declarations) {
      const active = await createTestDatabase(declaration as never, kindOf(declaration, entries));
      const capability = (declaration as unknown as { capability: { default?: unknown } })
        .capability;
      opened.push({
        id: getDescriptorIdentity(declaration as object),
        context: active.context as object,
        close: active.close,
        primary: capability.default === true || declarations.length === 1,
      });
    }
  } catch (error) {
    await Promise.allSettled(opened.map((item) => item.close()));
    throw error;
  }
  const primary = opened.find((item) => item.primary)?.context;
  let closing: Promise<void> | undefined;
  return Object.freeze({
    context:
      opened.length === 0
        ? {}
        : Object.freeze({
            ...(primary === undefined ? {} : { database: primary }),
            databases: Object.freeze(
              Object.fromEntries(opened.map((item) => [item.id, item.context])),
            ),
          }),
    ...(primary === undefined ? {} : { primary }),
    close: () =>
      (closing ??= Promise.allSettled(opened.map((item) => item.close())).then(() => undefined)),
  });
}
