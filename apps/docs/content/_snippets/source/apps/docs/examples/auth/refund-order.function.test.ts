/** Tests a function's access rule with `@relkit/testing`, passing the caller as `principal`. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import type { AccessPrincipal } from "relkit/contracts";
import { refundOrder } from "./refund-order.function.js";

const session = { user: { id: "user-1" }, session: { id: "session-1" } };

/** A signed-in caller with one role and the given permissions. */
function caller(role: string, ...permissions: string[]): () => Promise<AccessPrincipal<unknown>> {
  return async () => ({
    kind: "user",
    session,
    roles: [role],
    hasPermission: async (permission) => permissions.includes(permission),
  });
}

test("an anonymous caller is unauthenticated", async () => {
  await expect(invokeFunction(refundOrder, { orderId: "order-1" })).rejects.toMatchObject({
    id: "unauthenticated",
  });
});

test("a caller without the role or the permission is denied", async () => {
  await expect(
    invokeFunction(refundOrder, { orderId: "order-1" }, { principal: caller("member") }),
  ).rejects.toMatchObject({ id: "access-denied" });
  await expect(
    invokeFunction(refundOrder, { orderId: "order-1" }, { principal: caller("support") }),
  ).rejects.toMatchObject({ id: "access-denied" });
});

test("allow decides last, with the validated input", async () => {
  const support = caller("support", "orders:refund");
  await expect(
    invokeFunction(refundOrder, { orderId: "order-1" }, { principal: support }),
  ).resolves.toEqual({ refunded: true });
  await expect(
    invokeFunction(refundOrder, { orderId: "locked" }, { principal: support }),
  ).rejects.toMatchObject({ id: "access-denied" });
});
