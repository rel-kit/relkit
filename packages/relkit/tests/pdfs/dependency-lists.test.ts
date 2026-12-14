/** A PDF listed by name (design D3) renders through the client the map form builds. */
import { describe, expect, test } from "vitest";
import { invokeFunction, type InvocationTarget } from "../../src/engine/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { binding, invoice } from "./fixtures/pdfs.ts";

bindDescriptorIdentity(invoice, "orders.invoice");

const print: InvocationTarget = {
  id: "orders.print",
  input: s.object({}),
  output: s.object({ filename: s.string(), bytes: s.number() }),
  dependencies: { pdfs: ["orders.invoice"] } as never,
  handler: async (_, context) => {
    const pdfs = (context as never as { pdfs: Record<string, Record<string, unknown>> }).pdfs;
    const client = pdfs.orders!.invoice as unknown as {
      render: (input: unknown) => Promise<{ filename: string; bytes: Uint8Array }>;
    };
    const file = await client.render({ orderId: "ord_1", lines: ["Keyboard"] });
    return { filename: file.filename, bytes: file.bytes.byteLength };
  },
};

describe("a listed PDF", () => {
  test("renders through context.pdfs.<service>.<word>", async () => {
    const result = (await invokeFunction(
      print,
      {},
      {
        clients: { pdfs: { "orders.invoice": binding() } },
      },
    )) as { filename: string; bytes: number };
    expect(result.filename).toBe("invoice-ord_1.pdf");
    expect(result.bytes).toBeGreaterThan(0);
  });
});
