/** Email and PDF descriptors and the email adapter contract load no module of the engines. */
import { expect, mock, test } from "bun:test";

/** Every engine module RelKit could reach; each import of one is recorded. */
const ENGINE_MODULES = [
  "react",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom",
  "react-dom/server",
  "react-email",
  "@react-email/render",
  "takumi-pdf",
  "takumi-pdf/primitives",
  "takumi-pdf/no-init",
] as const;

const seen: string[] = [];
for (const name of ENGINE_MODULES)
  mock.module(name, () => {
    seen.push(name);
    return {};
  });

test("the guard records an engine import", async () => {
  // Through a variable: the package is not a dependency of relkit, only mocked here.
  const engine: string = ENGINE_MODULES[5];
  await import(engine);
  expect(seen).toEqual(["react-email"]);
  seen.length = 0;
});

test("evaluating an email descriptor loads no module of react or react-email", async () => {
  const { defineEmail } = await import("../../src/app/emails.js");
  const { s } = await import("../../src/schema/index.js");
  const email = defineEmail({
    id: "orders.receipt",
    input: s.object({ orderId: s.string() }),
    subject: ({ orderId }) => `Receipt ${orderId}`,
    examples: { paid: { orderId: "ord_1" } },
  });
  expect(seen).toEqual([]);
  expect(email).toMatchObject({ kind: "email", id: "orders.receipt" });
  expect(Object.isFrozen(email)).toBe(true);
});

test("evaluating a PDF descriptor loads no module of react or takumi-pdf", async () => {
  const { definePdf } = await import("../../src/app/pdfs.js");
  const { s } = await import("../../src/schema/index.js");
  const pdf = definePdf({
    id: "orders.invoice",
    input: s.object({ orderId: s.string() }),
    size: "a4",
    filename: ({ orderId }) => `invoice-${orderId}.pdf`,
  });
  expect(seen).toEqual([]);
  expect(pdf).toMatchObject({ kind: "pdf", id: "orders.invoice", size: "a4" });
});

test("importing relkit/emails/provider loads no module of react or react-email", async () => {
  const provider = await import("../../src/emails/provider.js");
  const behavior = provider.defineEmailBehavior({ cancel: true });
  expect(seen).toEqual([]);
  expect(behavior.value).toEqual({ capabilities: { cancel: true } });
  expect(new provider.EmailProviderError("refused", { status: 422 })).toMatchObject({
    name: "EmailProviderError",
    status: 422,
  });
});

test("importing relkit/emails, relkit/functions and relkit/config loads no module of an engine", async () => {
  const emails = await import("../../src/emails/index.js");
  await import("../../src/functions/index.js");
  await import("../../src/config/index.js");
  expect(seen).toEqual([]);
  // The components are lazy: they exist without the engine and load it only to render.
  expect(typeof emails.Button).toBe("function");
  expect(() => (emails.Button as (props: object) => unknown)({})).toThrow(
    expect.objectContaining({ code: "RELKIT_EMAIL_ENGINE_NOT_LOADED" }),
  );
  expect(seen).toEqual([]);
});
