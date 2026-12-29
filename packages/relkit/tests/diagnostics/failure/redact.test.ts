/** Checks each form of secret the redactor masks, and the ordinary words it leaves alone. */
import { describe, expect, it } from "vitest";
import { redactText } from "../../../src/diagnostics/failure/index.js";

describe("redactText", () => {
  it.each([
    ["URL credentials", "at postgres://app:hun@ter2@db:5432/app", "at postgres://***@db:5432/app"],
    ["a secret query parameter", "GET /x?token=abc123&page=2", "GET /x?token=***&page=2"],
    ["a query parameter named key", "GET /x?a=1&key=abc123", "GET /x?a=1&key=***"],
    ["an authorization header", "Authorization: Digest abc, def", "Authorization: ***"],
    [
      "a digest header",
      'Authorization: Digest username="u", response="6629f"\nnext',
      "Authorization: ***\nnext",
    ],
    [
      "a signed AWS header",
      "authorization: AWS4-HMAC-SHA256 Credential=AKIA/x, Signature=dead",
      "authorization: ***",
    ],
    [
      "a header inside quotes",
      `curl -H 'Authorization: Token abc' https://api.test`,
      `curl -H 'Authorization: ***' https://api.test`,
    ],
    ["a cookie with a quoted value", 'Cookie: a="q"; sid=topsecret', "Cookie: ***"],
    ["a URL password with a slash", "at postgres://app:pa/ss@db/app", "at postgres://***@db/app"],
    [
      "JSON inside a string",
      '{\\"password\\":\\"hunter2\\",\\"id\\":1}',
      '{\\"password\\":\\"***\\",\\"id\\":1}',
    ],
    ["a signed URL", "GET /x?X-Amz-Signature=dead&part=1", "GET /x?X-Amz-Signature=***&part=1"],
    ["a value with a comma", "DB_PASSWORD=hun,ter2, retry", "DB_PASSWORD=***, retry"],
    ["a quoted value cut short", 'password="hunter2 an', 'password="***"'],
    ["a quoted authorization header", '{"authorization":"Token abc"}', '{"authorization":"***"}'],
    ["a cookie header", "Cookie: sid=abc; theme=dark\nnext", "Cookie: ***\nnext"],
    ["a registry login", "//npm.test/:_auth=dXNlcg==", "//npm.test/:_auth=***"],
    ["a bearer value", "sent Bearer abcdefgh12", "sent Bearer ***"],
    ["a basic value", "sent Basic dXNlcjpwYXNz", "sent Basic ***"],
    ["a plain pair", "DB_PASSWORD=hunter2, retry", "DB_PASSWORD=***, retry"],
    ["a quoted pair", "password = 'two words' ok", "password = '***' ok"],
    ["a JSON pair", '{"apiKey": "a \\" b", "id": 1}', '{"apiKey": "***", "id": 1}'],
    ["a JSON web token", "got eyJhbGciOi.eyJzdWIiOi.c2ln!", "got ***!"],
    ["a provider key", "key sk-abcdefghijklmnop1234 refused", "key *** refused"],
    ["a payment key", "sk_live_abcdefgh12 refused", "*** refused"],
    ["a GitHub token", "ghp_abcdefghijklmnop1234 refused", "*** refused"],
    ["an npm token", "npm_abcdefghijklmnop1234 refused", "*** refused"],
    ["an AWS key ID", "AKIAABCDEFGHIJKLMNOP refused", "*** refused"],
    [
      "a private key",
      "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\nafter",
      "PRIVATE KEY ***\nafter",
    ],
  ])("masks %s", (_form, text, masked) => {
    expect(redactText(text)).toBe(masked);
  });

  it("masks the exact values of declared secrets, the longest first", () => {
    expect(redactText("got blue-whale and blue", ["blue", "blue-whale"])).toBe("got *** and ***");
  });

  it("does not mask a declared secret too short to tell from a word", () => {
    expect(redactText("1 of 10", ["1"])).toBe("1 of 10");
  });

  it("takes no quadratic time on a long line without a secret", () => {
    const started = performance.now();
    for (const part of ["a-", "a.", "a:", "://", "token ", "eyJa-", "x://a:b"]) {
      redactText(part.repeat(65_536 / part.length));
    }

    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("keeps every line and ordinary words", () => {
    const text = [
      "GET http://localhost:4873/@acme/shop 404",
      "Basic validation failed.",
      "Bearer authentication is off.",
      "  at src/a.ts:4:24",
    ].join("\n");

    expect(redactText(text)).toBe(text);
  });
});
