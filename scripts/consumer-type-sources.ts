/** Actual public native type exercises shared by emitted and packed consumer proof. */
export const authSource = `
import { betterAuth } from "better-auth";
import { defineBetterAuthService, type InferBetterAuthSession } from "@relkit/better-auth";
const auth = defineBetterAuthService({ auth: betterAuth({ emailAndPassword: { enabled: true } }) });
type Session = InferBetterAuthSession<typeof auth.handler>;
declare const session: Session;
const email: string = session.user.email;
const response: Promise<Response> | Response = auth.handler(new Request("http://localhost/api/auth/get-session"));
`;

export const harnessSource = `
import { createTestRuntime, createTestApplication, invokeFunction } from "@relkit/testing";
const runtime = createTestRuntime();
const closing: Promise<void> = runtime.close();
const create: typeof createTestApplication = createTestApplication;
const invoke: typeof invokeFunction = invokeFunction;
`;

export const sqliteSource = `
import { defineDatabase, defineEntity, type Database } from "relkit/database";
import { createTestApplication } from "@relkit/testing";
const User = defineEntity(
  "User",
  (t) => ({ id: t.id(), name: t.string() }),
  { extend: (repo) => ({ names: async () => (await repo.findMany({})).map(({ name }) => ({ name })) }) },
);
const service = defineDatabase({ entities: { users: User } });
async function read(database: Database<typeof service>) {
  const rows = await database.users.findMany({});
  const name: string | undefined = rows[0]?.name;
  const names: { name: string }[] = await database.users.names();
  return name;
}
const harness: typeof createTestApplication = createTestApplication;
`;

/** A wrong native extension result must remain a compiler error rather than erase into a permissive type. */
export const sqliteMisuseSource = sqliteSource.replace(
  "const names: { name: string }[] = await database.users.names();",
  "const invalid: number = (await database.users.names())[0]!.name;",
);
