/**
 * The signed causal token (Labs): it round-trips through the header and the cookie; a token with a
 * bad signature, another version or an unreadable payload counts as no token; a forged position far
 * ahead of the primary reads from a replica without waiting; a token survives a key rotation; a
 * process without a secret signs with a key of its own; and production refuses to open an entry
 * with replicas when no secret is set.
 */
import { expect, test } from "vitest";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { causalKeys } from "../../src/database/causal-keys.js";
import {
  CAUSAL_HEADER,
  formatCausalToken,
  parseCausalToken,
  requestCausalPositions,
  withCausalToken,
} from "../../src/database/causal-token.js";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import type { Database } from "../../src/database/index.js";
import { DIAGNOSTIC_CODES } from "../../src/diagnostics/codes/index.js";
import { database } from "./fixtures.js";
import { openTraced, traced } from "./telemetry-harness.js";

const positions = { default: "0/16B6C50", reports: "3E11FA47-71CA-11E1-9E33-C80AA9429562:1-5" };
/** A position no replica reaches. */
const farAhead = { default: "FFFFFFFF/FFFFFFFF" };
const secret = "a-secret-of-the-application";

/** Base64url of text, as the token writes its payload. */
const encode = (text: string) =>
  btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** Signs any text with a secret, as a server holding that secret would. */
async function sign(text: string, key: string): Promise<string> {
  const imported = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", imported, new TextEncoder().encode(text));
  return `${text}.${encode(String.fromCharCode(...new Uint8Array(bytes)))}`;
}

test("the token is v1.<payload>.<signature> and round-trips through the header and the cookie", async () => {
  const keys = await causalKeys({ secret });
  const token = await formatCausalToken(positions, keys);
  expect(token.split(".")).toHaveLength(3);
  expect(token).toBe(await sign(`v1.${encode(JSON.stringify(positions))}`, secret));
  expect(await parseCausalToken(token, keys)).toEqual(positions);
  const request = new Request("https://app.test/orders");
  const response = await withCausalToken(new Response("ok"), positions, request, keys);
  expect(response.headers.get(CAUSAL_HEADER)).toBe(token);
  const cookie = response.headers.get("set-cookie") ?? "";
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  const next = new Request("https://app.test/orders", {
    headers: { cookie: cookie.split(";")[0]! },
  });
  expect(await requestCausalPositions(next, keys)).toEqual(positions);
  const byHeader = new Request("https://app.test/orders", { headers: { [CAUSAL_HEADER]: token } });
  expect(await requestCausalPositions(byHeader, keys)).toEqual(positions);
  expect(await response.text()).toBe("ok");
});

test("a token with a bad signature counts as no token", async () => {
  const keys = await causalKeys({ secret });
  const [version, payload, signature] = (await formatCausalToken(positions, keys)).split(".");
  const forgedPayload = encode(JSON.stringify(farAhead));
  // Another payload under a real signature, a changed signature, another key, and no signature.
  expect(await parseCausalToken(`${version}.${forgedPayload}.${signature}`, keys)).toEqual({});
  expect(
    await parseCausalToken(`${version}.${payload}.${signature!.slice(0, -2)}AA`, keys),
  ).toEqual({});
  expect(await parseCausalToken(await sign(`v1.${payload}`, "another-secret"), keys)).toEqual({});
  expect(await parseCausalToken(`${version}.${payload}.`, keys)).toEqual({});
  expect(await parseCausalToken(`${version}.${payload}.not base64`, keys)).toEqual({});
  // The unsigned token of 0.13.
  expect(await parseCausalToken(`${version}.${payload}`, keys)).toEqual({});
});

test("a token of an unknown version counts as no token, even when it is signed", async () => {
  const keys = await causalKeys({ secret });
  const payload = encode(JSON.stringify(positions));
  expect(await parseCausalToken(await sign(`v2.${payload}`, secret), keys)).toEqual({});
  expect(await parseCausalToken(await sign(`.${payload}`, secret), keys)).toEqual({});
  expect(await parseCausalToken(`v1.${payload}.x.y`, keys)).toEqual({});
});

test("a signed token with an unreadable payload counts as no token", async () => {
  const keys = await causalKeys({ secret });
  for (const payload of [encode("not json"), encode("[1]"), encode("null"), "***"])
    expect(await parseCausalToken(await sign(`v1.${payload}`, secret), keys)).toEqual({});
  // A readable payload keeps only entries with a position's shape.
  const mixed = encode(JSON.stringify({ default: "0/1", bad: 5, "no space": "0/2" }));
  expect(await parseCausalToken(await sign(`v1.${mixed}`, secret), keys)).toEqual({
    default: "0/1",
  });
  expect(await parseCausalToken(null, keys)).toEqual({});
  expect(await parseCausalToken("x".repeat(5000), keys)).toEqual({});
});

test("a token survives a key rotation: the previous key is still accepted", async () => {
  const before = await causalKeys({ secret: "old-secret" });
  const token = await formatCausalToken(positions, before);
  const rotated = await causalKeys({ secret: "new-secret", previous: "old-secret" });
  expect(await parseCausalToken(token, rotated)).toEqual(positions);
  // New tokens are signed with the new key, which a server still on the old key alone refuses.
  const next = await formatCausalToken(positions, rotated);
  expect(next).toBe(await sign(`v1.${encode(JSON.stringify(positions))}`, "new-secret"));
  expect(await parseCausalToken(next, before)).toEqual({});
  // Once the previous key is removed, the old token counts as no token.
  expect(await parseCausalToken(token, await causalKeys({ secret: "new-secret" }))).toEqual({});
});

test("without a secret a process signs with a key of its own", async () => {
  const mine = await causalKeys();
  const token = await formatCausalToken(positions, mine);
  expect(await parseCausalToken(token, mine)).toEqual(positions);
  // Another process, and an empty secret, have another key.
  expect(await parseCausalToken(token, await causalKeys())).toEqual({});
  expect(await parseCausalToken(token, await causalKeys({ secret: "", previous: "" }))).toEqual({});
});

test("a forged far-ahead position reads from a replica without waiting", async () => {
  const active = await openTraced();
  // The entry's own database stands in for a replica that waits five seconds for a position.
  const replicaSet = {
    entry: "default",
    dialect: "postgres" as const,
    primary: active.orm,
    replicas: [{ name: "default.replicas[0]", orm: active.orm }],
    waitMs: 5000,
  };
  const services = new Map([["main", { ...active, replicaSet }]]);
  const keys = await causalKeys({ secret });
  const route = async (token: string) => {
    const request = new Request("https://app.test/", { headers: { [CAUSAL_HEADER]: token } });
    const carried = await requestCausalPositions(request, keys);
    const { spans } = await traced(async () => {
      await runDatabaseInvocation(
        services as never,
        { routing: { access: "read", positions: carried } },
        (invocation) => (invocation.database("main") as Database<typeof database>).users.count(),
      );
    });
    return spans.find((span) => span.name === "relkit.database.count")?.attributes;
  };
  try {
    const forged = await sign(`v1.${encode(JSON.stringify(farAhead))}`, "the-forger's-guess");
    expect(await route(forged)).toMatchObject({
      "relkit.database.target": "replica",
      "relkit.database.target_reason": "no-token",
      "relkit.database.replica": "default.replicas[0]",
    });
    // The same position under the application's signature is checked, and no replica has it.
    expect(await route(await formatCausalToken(farAhead, keys))).toMatchObject({
      "relkit.database.target": "primary",
      "relkit.database.target_reason": "replica-behind",
    });
  } finally {
    await active.close();
  }
});

test("production refuses an entry with replicas when no causal secret is set", async () => {
  const connection = {
    entry: "main",
    adapterId: "postgres",
    url: "postgres://127.0.0.1:1/none",
    replicas: ["postgres://127.0.0.1:1/replica"],
  };
  // Refused before a driver is loaded or a connection opened.
  const start = activateDatabaseService(database, { connection, requireCausalSecret: true });
  await expect(start).rejects.toMatchObject({
    code: "RELKIT_DB_CAUSAL_SECRET",
    message:
      "RELKIT_DB_CAUSAL_SECRET: database.main has read replicas and RELKIT_CAUSAL_SECRET is not set; set it to the same random value on every server",
  });
  // With a secret, or without replicas, the same options reach the driver.
  await expect(activateDatabaseService(database, { connection })).rejects.not.toMatchObject({
    code: "RELKIT_DB_CAUSAL_SECRET",
  });
  const { replicas: _replicas, ...single } = connection;
  await expect(
    activateDatabaseService(database, { connection: single, requireCausalSecret: true }),
  ).rejects.not.toMatchObject({ code: "RELKIT_DB_CAUSAL_SECRET" });
  const entry = DIAGNOSTIC_CODES.find(({ code }) => code === "RELKIT_DB_CAUSAL_SECRET");
  expect(entry?.fix).toContain("RELKIT_CAUSAL_SECRET_PREVIOUS");
});
