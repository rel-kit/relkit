/**
 * The coded errors of the capability conformance (`capabilities-conformance.ts`) on MySQL: a failed
 * write reaches the caller as a `DatabaseError` with a `RELKIT_DB_*` code, whose cause is a plain
 * `Error` with the driver's message, never a class of the ORM beneath.
 */
import { strict as assert } from "node:assert";
import { DatabaseError, defineDatabase, sql, type Database } from "relkit/database";
import { Account, Organization, Project } from "./capabilities-entities.ts";

/** The service the error codes run on. */
export const errorService = defineDatabase({
  entities: { accounts: Account, organizations: Organization, projects: Project },
});

/**
 * Checks a unique key, a foreign key and a statement on a missing table.
 * @param db - The service's database, with its filters off.
 */
export async function assertErrorCodes(db: Database<typeof errorService>): Promise<void> {
  await db.accounts.insert({ data: { email: "a@acme.test", plan: "free" } });
  await expectCode(
    () => db.accounts.insert({ data: { email: "a@acme.test", plan: "pro" } }),
    "RELKIT_DB_UNIQUE_VIOLATION",
  );
  await expectCode(
    () => db.projects.insert({ data: { tenantId: "a", name: "p", organization: 999_999 } }),
    "RELKIT_DB_FOREIGN_KEY_VIOLATION",
  );
  await expectCode(() => db.query(sql`select * from no_such_table`), "RELKIT_DB_STATEMENT_FAILED");
}

/**
 * Runs a call that must fail with a code.
 * @param run - The call. @param code - The code it must fail with.
 */
async function expectCode(run: () => Promise<unknown>, code: string): Promise<void> {
  const error = await run().then(
    () => new Error("the call did not fail"),
    (thrown: unknown) => thrown,
  );
  assert.ok(error instanceof DatabaseError, String(error));
  assert.equal(error.code, code);
  if (error.cause !== undefined) assert.equal(Object.getPrototypeOf(error.cause), Error.prototype);
}
