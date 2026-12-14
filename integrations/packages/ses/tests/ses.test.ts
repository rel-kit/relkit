/** `@relkit/ses` against a local stub of SES API v2, with signatures the stub verifies. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineApp, defineEnv, env, envVar } from "relkit/config";
import { EmailProviderError } from "relkit/emails/provider";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createEmailsConformanceHarness } from "@relkit/testing/emails-conformance";
import { ses, sesCapabilities } from "../src/index.ts";
import { createSesProvider, encodeSubject, signRequest } from "../src/runtime/index.ts";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { CREDENTIALS, startSesStub, verifies, type SesStub } from "./ses-stub.ts";

let stub: SesStub;
const context = () => ({ signal: new AbortController().signal, entry: "email" });
const provider = (extra: { sessionToken?: string; configurationSet?: string } = {}) =>
  createSesProvider({
    region: "eu-west-1",
    credentials: {
      ...CREDENTIALS,
      ...(extra.sessionToken === undefined ? {} : { sessionToken: extra.sessionToken }),
    },
    ...(extra.configurationSet === undefined ? {} : { configurationSet: extra.configurationSet }),
    endpoint: stub.url,
    fetch: stub.fetch,
  });
const message = {
  from: "Acme <hello@acme.dev>",
  to: ["ada@example.com"],
  cc: ["cc@example.com"],
  bcc: ["audit@example.com"],
  replyTo: "help@acme.dev",
  subject: "Receipt",
  html: "<p>Hi</p>",
  text: "Hi",
  headers: { "X-Order": "1" },
  tags: { kind: "receipt" },
  attachments: [
    { filename: "a.pdf", bytes: new Uint8Array([0, 255, 37]), contentType: "application/pdf" },
  ],
};

beforeEach(() => {
  stub = startSesStub();
});
afterEach(() => stub.stop());

test("the signer matches the AWS Signature Version 4 get-vanilla vector", async () => {
  const headers = await signRequest({
    method: "GET",
    url: "https://example.amazonaws.com/",
    headers: {},
    body: "",
    region: "us-east-1",
    service: "service",
    credentials: {
      accessKeyId: "AKIDEXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    },
    now: new Date("2015-08-30T12:36:00Z"),
  });
  expect(headers.authorization).toBe(
    "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
  );
});

test("send posts SendEmail with Content.Simple, signed for ses in the region", async () => {
  const { id } = await provider().send(
    { ...message, provider: { configurationSet: "receipts" } },
    context(),
  );
  const [request] = stub.requests;
  expect(id).toBe("ses-1");
  expect(request).toMatchObject({ method: "POST", path: "/v2/email/outbound-emails" });
  expect(request!.headers.get("authorization")).toMatch(
    /^AWS4-HMAC-SHA256 Credential=AKIDSTUB\/\d{8}\/eu-west-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/u,
  );
  expect(await verifies(request!, `${stub.url}/v2/email/outbound-emails`, "eu-west-1")).toBe(true);
  expect(request!.body).toEqual({
    FromEmailAddress: "Acme <hello@acme.dev>",
    Destination: {
      ToAddresses: ["ada@example.com"],
      CcAddresses: ["cc@example.com"],
      BccAddresses: ["audit@example.com"],
    },
    ReplyToAddresses: ["help@acme.dev"],
    Content: {
      Simple: {
        Subject: { Data: "Receipt", Charset: "UTF-8" },
        Body: {
          Html: { Data: "<p>Hi</p>", Charset: "UTF-8" },
          Text: { Data: "Hi", Charset: "UTF-8" },
        },
        Headers: [{ Name: "X-Order", Value: "1" }],
        Attachments: [{ FileName: "a.pdf", RawContent: "AP8l", ContentType: "application/pdf" }],
      },
    },
    EmailTags: [{ Name: "kind", Value: "receipt" }],
    ConfigurationSetName: "receipts",
  });
});

test("the host carries the region, and a non-ASCII subject is an RFC 2047 word", async () => {
  const seen: string[] = [];
  const recording = ((input: string | URL | Request) => {
    seen.push(String(input));
    return Promise.resolve(Response.json({ MessageId: "m-1" }));
  }) as typeof fetch;
  await createSesProvider({
    region: "ap-south-1",
    credentials: CREDENTIALS,
    fetch: recording,
  }).send(message, context());
  expect(seen).toEqual(["https://email.ap-south-1.amazonaws.com/v2/email/outbound-emails"]);
  expect(encodeSubject("Reçu")).toBe("=?UTF-8?B?UmXDp3U=?=");
  expect(encodeSubject("Receipt 1")).toBe("Receipt 1");
});

test("a session token is sent and signed as X-Amz-Security-Token", async () => {
  await provider({ sessionToken: "token-1", configurationSet: "default-set" }).send(
    message,
    context(),
  );
  const [request] = stub.requests;
  expect(request!.headers.get("x-amz-security-token")).toBe("token-1");
  expect(request!.headers.get("authorization")).toContain(
    "SignedHeaders=content-type;host;x-amz-date;x-amz-security-token,",
  );
  expect(await verifies(request!, `${stub.url}/v2/email/outbound-emails`, "eu-west-1")).toBe(true);
  expect((request!.body as { ConfigurationSetName: string }).ConfigurationSetName).toBe(
    "default-set",
  );
});

test("an SES refusal is EmailProviderError with the status and the error type", async () => {
  stub.answer(() =>
    Response.json(
      { message: "Email address is not verified." },
      {
        status: 400,
        headers: {
          "x-amzn-ErrorType":
            "MessageRejected:http://internal.amazon.com/coral/com.amazonaws.sesv2/",
        },
      },
    ),
  );
  const error = await provider()
    .send(message, context())
    .catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(EmailProviderError);
  expect(error).toMatchObject({
    status: 400,
    providerCode: "MessageRejected",
    message: "Email address is not verified.",
  });
});

test("options take secret bindings for credentials; the provider calls only its endpoint", () => {
  const adapter = ses({
    region: "eu-west-1",
    credentials: {
      accessKeyId: env.secret("NEWS_SES_ACCESS_KEY_ID"),
      secretAccessKey: env.secret("NEWS_SES_SECRET_ACCESS_KEY"),
    },
    configurationSet: "news",
  });
  expect(adapter.connection).toMatchObject({ region: "eu-west-1", configurationSet: "news" });
  expect(() =>
    ses({ credentials: { accessKeyId: "AKID" as never, secretAccessKey: "x" as never } }),
  ).toThrow(/secret binding/);
  expect(() => ses({ region: "Ireland" })).toThrow(/region name/);
  expect(
    defineApp({ env: defineEnv({}), providers: { email: ses(), news: adapter } }),
  ).toBeDefined();
});

providerEntryVariableScenarios("ses", {
  make: () => ses(),
  named: () =>
    ses({
      credentials: {
        accessKeyId: envVar.secret("NEWSLETTER_ACCESS_KEY_ID"),
        secretAccessKey: envVar.secret("NEWSLETTER_SECRET_ACCESS_KEY"),
      },
    }),
  field: "accessKeyId",
  variable: "NEWSLETTER_ACCESS_KEY_ID",
  others: ["NEWSLETTER_SECRET_ACCESS_KEY"],
});

test("the conformance suite passes", async () => {
  const report = await runConformance(
    createEmailsConformanceHarness({
      create: () => provider(),
      capabilities: sesCapabilities,
      delivered: async (id) => stub.delivered(id),
      fail: (failure) => stub.failNext(failure),
    }),
  );
  assertConformance(report);
  expect(report.results.filter((result) => result.outcome === "fail")).toEqual([]);
});
