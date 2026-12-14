/** Checks orders.function through the supported public RelKit APIs. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { createOrder } from "@app/services/orders/functions/create-order.function.js";
import { priceOrder } from "@app/services/orders/functions/price-order.function.js";

test("createOrder invokes pricing", async () => {
  const result = await invokeFunction(
    createOrder,
    { orderId: "order-1", sku: "book", quantity: 3 },
    {
      clients: {
        functions: {
          orders: {
            priceOrder: (input: { quantity: number }) => invokeFunction(priceOrder, input),
          },
        },
      },
    },
  );

  expect(result).toEqual({ orderId: "order-1", sku: "book", totalCents: 300 });
});
