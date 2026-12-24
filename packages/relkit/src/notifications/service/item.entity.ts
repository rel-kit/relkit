/** One notification of one user, or a broadcast, whose user is empty. A push alone keeps one too. */
import { defineEntity } from "../../database/define-entity.js";
import { exactString } from "../../database/fields.js";

export const Item = defineEntity(
  "Item",
  (t) => ({
    id: t.id("uuid"),
    userId: exactString(),
    notification: exactString(),
    title: t.text(),
    body: t.text().nullable(),
    url: t.text().nullable(),
    imageUrl: t.text().nullable(),
    data: t.json().nullable(),
    idempotencyKey: exactString().nullable(),
    /** When the key was last used again: a write of a row that exists shows by it. */
    repeatedAt: t.datetime().nullable(),
    inbox: t.boolean(),
    createdAt: t.datetime(),
    seenAt: t.datetime().nullable(),
    readAt: t.datetime().nullable(),
    archivedAt: t.datetime().nullable(),
  }),
  {
    table: "items",
    uniques: [["notification", "userId", "idempotencyKey"]],
    indexes: [["userId", "inbox", "archivedAt", "createdAt", "id"], ["createdAt"]],
  },
);
