/**
 * Better Auth on a `relkit/database` service through RelKit's adapter: sign-up, sign-in, the
 * session and the organization plugin on a request of its own, auth writes that join an
 * invocation's transaction (and roll back with it), and the registered schema check reporting
 * `RELKIT_AUTH_SCHEMA_MISMATCH` for a column the database lacks.
 */
import { failureOf } from "relkit/diagnostics/failure";
import { afterEach, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { organization } from "better-auth/plugins";
import { defineDatabase } from "relkit/database";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";
import {
  activateBetterAuthService,
  defineBetterAuthService,
  relkitAuthDatabase,
} from "../src/index.ts";
import { authEntities } from "./fixtures/auth.entities.ts";

const database = defineDatabase({ entities: authEntities });
const opened: { close(): Promise<void> }[] = [];
afterEach(async () => {
  for (const active of opened.splice(0)) await active.close();
});

/** A fresh in-memory database with every auth table. */
async function open() {
  const active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect,
  });
  opened.push(active);
  await active.createSchema();
  return active;
}

const settings = {
  secret: "relkit-adapter-secret-relkit-adapter-secret",
  baseURL: "http://localhost",
  emailAndPassword: { enabled: true },
  plugins: [organization({ teams: { enabled: true } })],
};

/** Auth over the activation, resolving the given context per call. */
function activate(current: () => object) {
  const service = defineBetterAuthService({ auth: betterAuth(settings) });
  return activateBetterAuthService(service, relkitAuthDatabase(current), "/api/auth", {
    isolated: true,
  });
}

test("sign-up, sign-in, the session and an organization on a request of their own", async () => {
  const active = await open();
  const auth = await activate(() => active.context);
  const signUp = await auth.api.signUpEmail({
    body: { email: "ada@example.com", password: "correct-horse-battery", name: "Ada" },
    returnHeaders: true,
  });
  const cookie = signUp.headers.get("set-cookie")!.split(";")[0]!;
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  expect(session?.user.email).toBe("ada@example.com");
  // The session row is committed: another session of the same database reads it.
  const tables = active.context as unknown as Record<
    string,
    { count(args: object): Promise<number> }
  >;
  expect(await tables.authSessions!.count({})).toBe(1);
  const signIn = await auth.api.signInEmail({
    body: { email: "ada@example.com", password: "correct-horse-battery" },
    returnHeaders: true,
  });
  expect(signIn.headers.get("set-cookie")).toContain("better-auth.session_token");
  const org = await auth.api.createOrganization({
    body: { name: "Acme", slug: "acme" },
    headers: new Headers({ cookie }),
  });
  expect(org?.slug).toBe("acme");
  expect(await tables.authMembers!.count({})).toBe(1);
});

test("inside an invocation, auth writes join its transaction and roll back with it", async () => {
  const active = await open();
  const activations = new Map([["database", active as never]]);
  let current: object = active.context;
  const auth = await activate(() => current);
  const failure = await runDatabaseInvocation(activations, {}, async (invocation) => {
    current = invocation.database("database");
    await auth.api.signUpEmail({
      body: { email: "rolled@example.com", password: "correct-horse-battery", name: "R" },
    });
    throw new Error("handler failed");
  }).catch((error: unknown) => error);
  current = active.context;
  expect((failure as Error).message).toBe("handler failed");
  const tables = active.context as unknown as Record<
    string,
    { count(args: object): Promise<number> }
  >;
  expect(await tables.authUsers!.count({})).toBe(0);
  await runDatabaseInvocation(activations, {}, async (invocation) => {
    current = invocation.database("database");
    await auth.api.signUpEmail({
      body: { email: "kept@example.com", password: "correct-horse-battery", name: "K" },
    });
  });
  current = active.context;
  expect(await tables.authUsers!.count({})).toBe(1);
});

test("a column the database lacks fails activation with RELKIT_AUTH_SCHEMA_MISMATCH", async () => {
  const active = await open();
  await (active.context as unknown as { query(statement: unknown): Promise<unknown> }).query(
    (await import("relkit/database")).sql`alter table "session" drop column "ipAddress"`,
  );
  const failure = await activate(() => active.context).then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(failure).toMatchObject({ code: "RELKIT_AUTH_SCHEMA_MISMATCH" });
  const message = (failure as Error).message;
  expect(message).toContain("session.ipAddress");
  expect(failureOf(failure)?.fix?.text).toContain("relkit db migrate up");
});
