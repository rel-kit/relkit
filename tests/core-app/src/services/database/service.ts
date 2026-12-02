/** Opens the SQLite database of the auth tables with the driver of the runtime that serves the app. */
import { defineDrizzleService } from "@relkit/drizzle";
import { openSqliteDatabase } from "@relkit/drizzle/sqlite";
import * as schema from "./schema/index.js";

export default defineDrizzleService({
  schema,
  client: ({ env }) => openSqliteDatabase(env.DATABASE_PATH),
  dispose: (database) => database.$client.close(),
});
