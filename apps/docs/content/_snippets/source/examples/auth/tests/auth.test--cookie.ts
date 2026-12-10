const credentials = { name: "Demo", email: "demo@example.com", password: "password123" };
const headers = { "content-type": "application/json", origin: "http://127.0.0.1:3000" };
const signup = await application.http.post("/api/auth/sign-up/email", {
  headers,
  body: JSON.stringify(credentials),
});
expect(signup.status).toBe(200);
const cookie = signup.headers.get("set-cookie")?.split(";", 1)[0];
expect(cookie).toContain("better-auth");
const authenticated = { cookie: cookie ?? "" };
const profile = await application.http.get("/account/profile", { headers: authenticated });
expect(profile.status).toBe(200);
