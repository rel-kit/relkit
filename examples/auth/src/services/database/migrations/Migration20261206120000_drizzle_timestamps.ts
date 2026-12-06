/**
 * The Drizzle schema stored Better Auth's dates as `integer({ mode: "timestamp" })`, in seconds; the
 * entities read and write SQLite dates in milliseconds. This converts the rows of a database adopted
 * with `create --initial`. A value below 100000000000 is a time in seconds (in milliseconds it would be
 * before March 1973), so rows written in milliseconds, and a database created by these migrations,
 * are left as they are.
 */
import { Migration } from "relkit/database/migrations";

const columns: Readonly<Record<string, readonly string[]>> = {
  user: ["createdAt", "updatedAt"],
  session: ["expiresAt", "createdAt", "updatedAt"],
  account: ["accessTokenExpiresAt", "refreshTokenExpiresAt", "createdAt", "updatedAt"],
  verification: ["expiresAt", "createdAt", "updatedAt"],
};

export class Migration20261206120000_drizzle_timestamps extends Migration {

  override name = 'Migration20261206120000_drizzle_timestamps';

  override up(): void | Promise<void> {
    for (const [table, names] of Object.entries(columns))
      for (const column of names)
        this.addSql(
          `update \`${table}\` set \`${column}\` = \`${column}\` * 1000 where typeof(\`${column}\`) = 'integer' and \`${column}\` < 100000000000;`,
        );
  }

  override down(): void | Promise<void> {
    // Milliseconds are what the entities read; nothing is converted back.
  }

}
