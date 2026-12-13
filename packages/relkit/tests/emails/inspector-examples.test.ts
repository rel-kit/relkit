/** The Inspector API returns an email's template file and its examples in declared order. */
import { expect, test } from "bun:test";
import { projectDescriptors } from "../../src/inspector-api/graph-utils.js";

test("the graph projection keeps an email's template and examples in declared order", () => {
  const [email] = projectDescriptors([
    {
      kind: "email",
      id: "orders.receipt",
      source: { file: "src/services/orders/emails/order-receipt.email.ts", line: 1, column: 1 },
      template: "src/templates/emails/order-receipt.tsx",
      examples: [
        { name: "refunded", input: { orderId: "ord_2" } },
        { name: "paid", input: { orderId: "ord_1" } },
      ],
    },
  ]);
  expect(email).toMatchObject({
    template: "src/templates/emails/order-receipt.tsx",
    examples: [
      { name: "refunded", input: { orderId: "ord_2" } },
      { name: "paid", input: { orderId: "ord_1" } },
    ],
  });
});
