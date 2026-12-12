import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { compileProject } from "./fixture-runner.ts";

const ROOT = resolve(import.meta.dir, "fixtures", "emails-pdfs");

test("emails and PDFs are graph nodes with their template, and dependencies are edges", async () => {
  const run = await compileProject("emails-pdfs", ROOT);
  const graph = JSON.parse(run.graphBytes) as {
    nodes: readonly Record<string, unknown>[];
    edges: readonly Record<string, unknown>[];
  };
  const node = (id: string) => graph.nodes.find((entry) => entry.id === id);
  expect(node("orders.receipt")).toMatchObject({
    kind: "email",
    domainId: "orders",
    source: { file: "src/services/orders/emails/order-receipt.email.ts" },
    examples: [{ name: "paid", input: { orderNumber: "1001" } }],
    template: "src/templates/emails/order-receipt.tsx",
    input: { type: "object", required: ["orderNumber"] },
  });
  expect(node("orders.refund")).toMatchObject({
    kind: "email",
    template: "src/templates/emails/order-receipt.tsx",
  });
  expect(node("orders.invoice")).toMatchObject({
    kind: "pdf",
    domainId: "orders",
    size: "letter",
    template: "src/templates/pdfs/invoice.tsx",
    input: { type: "object", required: ["invoiceNumber"] },
  });
  expect(graph.edges).toContainEqual({
    kind: "uses-email",
    from: "orders.close",
    to: "orders.receipt",
  });
  expect(graph.edges).toContainEqual({
    kind: "uses-pdf",
    from: "orders.close",
    to: "orders.invoice",
  });
  expect(run.diagnostics.filter((entry) => entry.severity === "error")).toEqual([]);
});

test("an email in a file without the suffix gets the convention warning", async () => {
  const run = await compileProject("emails-pdfs", ROOT);
  expect(run.diagnostics).toContainEqual(
    expect.objectContaining({
      code: "RELKIT_CONVENTION_SUFFIX",
      descriptorId: "orders.refund",
      file: "src/services/orders/emails/order-refund.ts",
      message: expect.stringContaining('".email.ts"'),
    }),
  );
  expect(run.diagnostics.filter((entry) => entry.code.startsWith("RELKIT_CONVENTION")).length).toBe(
    1,
  );
});
