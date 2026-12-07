/** Better Auth on relkit/database: sign-up, the session, a protected route, sign-out and sign-in. */
import { expect, test } from "vitest";
import { call, unique } from "./support.js";

const cookieOf = (answer: { readonly headers: Headers }) =>
  answer.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");

test("a user signs up, reaches a protected route, signs out and signs in", async () => {
  const user = { name: "Ada", email: `${unique("ada")}@example.com`, password: "password-12345" };
  expect(await call("GET", "/account/profile")).toMatchObject({
    status: 401,
    body: { code: "unauthenticated" },
  });
  const signedUp = await call("POST", "/api/auth/sign-up/email", user);
  expect(signedUp.status).toBe(200);
  const cookie = cookieOf(signedUp);
  expect(cookie).toContain("better-auth");
  expect(await call("GET", "/account/profile", undefined, { cookie })).toMatchObject({
    status: 200,
    body: { authenticated: true, userId: signedUp.body.user.id },
  });
  expect((await call("POST", "/api/auth/sign-out", {}, { cookie })).status).toBe(200);
  expect((await call("GET", "/account/profile", undefined, { cookie })).status).toBe(401);
  const wrong = await call("POST", "/api/auth/sign-in/email", { ...user, password: "no" });
  expect(wrong.status).toBe(401);
  const signedIn = await call("POST", "/api/auth/sign-in/email", user);
  expect(signedIn.status).toBe(200);
  expect(
    (await call("GET", "/account/profile", undefined, { cookie: cookieOf(signedIn) })).status,
  ).toBe(200);
});
