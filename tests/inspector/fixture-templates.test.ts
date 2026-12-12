import { describe, expect, test } from "bun:test";
import {
  createInspectorFixture,
  FIXTURE_GENERATION_ID,
  FIXTURE_GRAPH_HASH,
} from "./fixture-backend.ts";

const headers = {
  "x-relkit-api-version": "1",
  "x-relkit-api-protocol": "relkit.inspector",
  "content-type": "application/json",
};

describe("inspector fixture emails and PDFs", () => {
  test("lists them from the graph and serves their actions and outbox", async () => {
    const fixture = createInspectorFixture();
    const get = (path: string) =>
      fixture.app.request(`http://fixture/_relkit/v1${path}`, { headers });
    const post = (path: string, body: Record<string, unknown>) =>
      fixture.app.request(`http://fixture/_relkit/v1/actions${path}`, {
        method: "POST",
        headers: { ...headers, "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({
          generationId: FIXTURE_GENERATION_ID,
          graphHash: FIXTURE_GRAPH_HASH,
          idempotencyKey: crypto.randomUUID(),
          ...body,
        }),
      });
    const emails = (await (await get("/emails")).json()).items.map((item: any) => item.id);
    const pdfs = (await (await get("/pdfs")).json()).items.map((item: any) => item.id);
    expect(emails).toEqual(["orders.receipt", "orders.shipped"]);
    expect(pdfs).toEqual(["orders.invoice", "orders.catalog"]);

    const rendered = await post("/emails/orders.receipt/render", { input: { orderId: "ord_1" } });
    expect(rendered.status).toBe(200);
    expect((await rendered.json()).preview.subject).toBe("Receipt for ord_1");

    const destination = await (await get("/runtime/emails/orders.receipt/destination")).json();
    expect(destination.destination).toMatchObject({
      destination: "outbox",
      missing: ["RESEND_API_KEY"],
    });
    const outbox = await (await get("/runtime/emails/outbox")).json();
    expect(outbox.outbox.emails.map((email: any) => email.status)).toEqual([
      "sent",
      "scheduled",
      "canceled",
    ]);

    const invoice = (
      await (
        await post("/pdfs/orders.invoice/render", { input: { orderId: "ord_1" }, size: "letter" })
      ).json()
    ).pdf;
    expect(invoice).toMatchObject({
      filename: "invoice-ord_1.pdf",
      pages: 2,
      pageSize: "letter",
      tooLarge: false,
    });
    const catalog = (await (await post("/pdfs/orders.catalog/render", { input: {} })).json()).pdf;
    expect(catalog).toMatchObject({ pages: 3, tooLarge: true });
    expect(catalog.content).toBeUndefined();
  });
});
