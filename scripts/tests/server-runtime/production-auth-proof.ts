/** Exercises repaired production SQLite and native Better Auth through real requests. */
import { strict as assert } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Schema } from "effect";

/** Fixture-only environment; the owned runtime assigns its actual URL before startup. */
export const PRODUCTION_AUTH_SECRET =
  "isolated-production-proof-secret-never-use-in-production-12345";

/**
 * Creates the empty SQLite file of the `auth` entry; the build's `server/start.js` applies the
 * auth migrations to it before the server reports ready.
 * @param root - Owned acceptance fixture or relocated application root.
 * @returns The database path.
 */
export async function prepareProductionDatabase(root: string): Promise<string> {
  const state = join(root, ".relkit/state");
  await mkdir(state, { recursive: true });
  const database = join(state, "auth.sqlite");
  await writeFile(database, "");
  return database;
}

/**
 * Verifies real signup, authenticated lookup, signout invalidation and signin.
 * @param url - Actual allocated HTTP origin of the owned production server.
 * @returns After signup, authenticated lookup, signout invalidation and fresh signin pass.
 */
export async function verifyProductionAuth(url: string): Promise<void> {
  const session = await signupProductionAuth(url);
  await signInProductionAuth(url, session);
}

/**
 * Acquires a native session with real migrated SQLite tables.
 * @param url - Actual allocated HTTP origin of the owned production server.
 * @returns Native credentials, origin headers and the issued authenticated session cookie.
 */
async function signupProductionAuth(url: string) {
  assert.equal((await fetch(`${url}/account/profile`)).status, 401);
  const credentials = {
    name: "Production",
    email: "production@example.com",
    password: "password123",
  };
  const headers = { "content-type": "application/json", origin: url };
  const signup = await fetch(`${url}/api/auth/sign-up/email`, {
    method: "POST",
    headers,
    body: JSON.stringify(credentials),
    signal: AbortSignal.timeout(5_000),
  });
  assert.equal(signup.status, 200, await signup.text());
  const cookie = signup.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(cookie?.includes("better-auth"));
  const profile = await fetch(`${url}/account/profile`, { headers: { cookie } });
  assert.equal(profile.status, 200);
  const response = await fetch(`${url}/api/auth/get-session`, { headers: { cookie } });
  const session = Schema.decodeUnknownSync(
    Schema.Struct({ user: Schema.Struct({ email: Schema.String }) }),
  )(await response.json());
  assert.equal(session.user.email, credentials.email);
  return { credentials, headers, cookie };
}

/**
 * Confirms persisted authentication works across invalidation and fresh session issuance.
 * @param url - Actual allocated HTTP origin of the owned production server.
 * @param session - Native signup credentials, origin headers and authenticated session cookie.
 * @returns After signout invalidation and a fresh signin produce the expected authorization behavior.
 */
async function signInProductionAuth(
  url: string,
  session: Awaited<ReturnType<typeof signupProductionAuth>>,
) {
  const signout = await fetch(`${url}/api/auth/sign-out`, {
    method: "POST",
    headers: { ...session.headers, cookie: session.cookie },
    body: "{}",
  });
  assert.equal(signout.status, 200);
  assert.equal(
    (await fetch(`${url}/account/profile`, { headers: { cookie: session.cookie } })).status,
    401,
  );
  const signin = await fetch(`${url}/api/auth/sign-in/email`, {
    method: "POST",
    headers: session.headers,
    body: JSON.stringify(session.credentials),
  });
  assert.equal(signin.status, 200, await signin.text());
  const cookie = signin.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(cookie?.includes("better-auth"));
  assert.equal((await fetch(`${url}/account/profile`, { headers: { cookie } })).status, 200);
}
