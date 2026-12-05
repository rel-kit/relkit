/** Resolves the `database` entry a test application's database service opens from. */
import { databaseEntryConnection, type DatabaseConnection } from "@relkit/drizzle/server";
import type { TestServiceEntries } from "./application-services.types.js";

/**
 * Picks the entry of a database service without a client, as the generated server does.
 * @param declaration - The Drizzle service descriptor.
 * @param entries - The application and variable values, when the harness has them.
 * @returns The activation option carrying the connection, or nothing.
 */
export function entryConnection(
  declaration: unknown,
  entries: TestServiceEntries | undefined,
): { readonly connection?: DatabaseConnection } {
  const capability = (declaration as { readonly capability?: Record<string, unknown> }).capability;
  if (entries === undefined || capability?.opensFrom !== "database") return {};
  const requested = typeof capability.connection === "string" ? capability.connection : undefined;
  const connection = databaseEntryConnection(entries.application, requested, entries.values);
  return connection === undefined ? {} : { connection };
}
