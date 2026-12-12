import { expect, test } from "bun:test";
import { defineEnv } from "relkit/config";
import { defineEmailBehavior } from "relkit/emails/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineEmail } from "../../packages/relkit/src/app/emails.ts";

const receipt = defineEmail({
  id: "orders.receipt",
  input: s.object({ orderNumber: s.string() }),
  subject: ({ orderNumber }) => `Receipt ${orderNumber}`,
});

function mailer() {
  return defineProviderAdapter({
    integration: defineIntegrationReference("test-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "test-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({
      status: true,
      batch: { max: 100, attachments: false, schedule: false },
    }),
  });
}

function compile(descriptors: readonly unknown[], mode?: "development" | "production") {
  return normalizeCompilation({
    descriptors,
    ...(mode === undefined ? {} : { mode }),
    runtimeIntegrationPackages: [
      {
        integrationId: "test-mail",
        packageName: "@relkit/test-mail",
        packageVersion: "0.1.0",
        exportName: "./runtime",
        registrations: [{ capability: "email", adapterId: "test-mail", protocolVersion: 1 }],
      },
    ],
  });
}

function messages(result: ReturnType<typeof compile>): readonly string[] {
  return result.diagnostics.map((diagnostic) => diagnostic.message);
}

test("an email uses the only email entry", () => {
  const application = defineApp({
    id: "one-mail",
    env: defineEnv({}),
    providers: { email: mailer() },
  });
  expect(messages(compile([application, receipt], "production"))).toEqual([]);
});

test("an email uses an entry whose key is not email", () => {
  const application = defineApp({
    id: "mail-key",
    env: defineEnv({}),
    providers: { mail: mailer() },
  });
  expect(messages(compile([application, receipt], "production"))).toEqual([]);
});

test("an email with two entries and no name fails and lists both", () => {
  const application = defineApp({
    id: "two-mail",
    env: defineEnv({}),
    providers: { marketing: mailer(), transactional: mailer() },
  });
  expect(messages(compile([application, receipt]))).toEqual([
    expect.stringContaining(
      'email "orders.receipt" needs a connection: "marketing", "transactional" can serve it',
    ),
  ]);
  const named = defineEmail({
    id: "orders.shipped",
    input: s.object({}),
    subject: "Shipped",
    connection: "transactional",
  });
  expect(messages(compile([application, named]))).toEqual([]);
});

test("an email uses the default entry when it serves email", () => {
  const application = defineApp({
    id: "default-mail",
    env: defineEnv({}),
    providers: { default: mailer(), marketing: mailer() },
  });
  expect(messages(compile([application, receipt], "production"))).toEqual([]);
});

test("an email without an entry fails only the production check", () => {
  const application = defineApp({ id: "no-mail", env: defineEnv({}) });
  expect(messages(compile([application, receipt], "development"))).toEqual([]);
  const production = compile([application, receipt], "production");
  expect(production.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
    "RELKIT_APP_STORE_REQUIRED",
  ]);
  expect(messages(production)[0]).toContain('email "orders.receipt"');
  expect(messages(production)[0]).toContain("providers");
});
