/** One call to a push provider, which waits here until the worker has made it. */
import { defineEntity } from "../../database/define-entity.js";
import { exactString } from "../../database/fields.js";

export const Delivery = defineEntity(
  "Delivery",
  (t) => ({
    id: t.id("uuid"),
    kind: t.enum(["push", "join", "leave", "forget", "cancel"]),
    itemId: t.uuid().nullable(),
    userId: exactString(),
    deviceId: t.uuid().nullable(),
    connection: exactString(),
    target: t.json().nullable(),
    message: t.json().nullable(),
    state: t.enum(["pending", "sending", "sent", "skipped", "expired", "failed", "cancelled"]),
    attempts: t.integer().default(0),
    nextAt: t.datetime(),
    expiresAt: t.datetime().nullable(),
    leaseOwner: exactString().nullable(),
    leaseUntil: t.datetime().nullable(),
    providerId: t.text().nullable(),
    lastError: t.text().nullable(),
    createdAt: t.datetime(),
    finishedAt: t.datetime().nullable(),
  }),
  {
    table: "deliveries",
    indexes: [["connection", "state", "nextAt"], ["itemId"], ["userId"], ["finishedAt"]],
  },
);
