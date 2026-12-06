/** General application acquisition: relkit/database services on test databases; never a Drizzle or authentication SDK. */
import { Effect } from "effect";
import { loadApplicationServices, soleNativeService } from "./application-service-discovery.js";
import type { TestServiceActivator } from "./application-services.types.js";
import { openRelkitTestDatabases } from "./application-database-services.js";

/** Rejects an unselected native helper before returning an incomplete application. */
export const activateGenericTestServices: TestServiceActivator = async (
  root,
  _env,
  _routes,
  entries,
) => {
  const declarations = await Effect.runPromise(loadApplicationServices(root));
  if (
    soleNativeService(declarations, "drizzle") !== undefined ||
    soleNativeService(declarations, "better-auth") !== undefined
  ) {
    throw new Error(
      "Native test applications require @relkit/testing/drizzle or @relkit/testing/better-auth",
    );
  }
  // relkit/database services open on test databases of their entries' kinds.
  const databases = await openRelkitTestDatabases(declarations, entries);
  return Object.freeze({ context: databases.context, close: databases.close });
};
