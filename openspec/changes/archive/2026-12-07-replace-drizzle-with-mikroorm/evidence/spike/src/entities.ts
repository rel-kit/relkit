/** The data-model example's two tables as MikroORM 7 `defineEntity` schemas (SQL and MongoDB variants). */
import { defineEntity, p } from "@mikro-orm/core";

export const User = defineEntity({
  name: "User",
  tableName: "users",
  properties: {
    id: p.integer().primary().autoincrement(),
    email: p.string().unique(),
    active: p.boolean().default(true),
  },
});

export const Membership = defineEntity({
  name: "Membership",
  tableName: "memberships",
  properties: {
    id: p.integer().primary().autoincrement(),
    organizationId: p.string(),
    userId: p.integer(),
    role: p.string(),
  },
  uniques: [{ name: "membership_identity", properties: ["organizationId", "userId"] }],
});

/** MongoDB has no autoincrement: string ids serialized from `_id`. */
export const MongoUser = defineEntity({
  name: "User",
  collection: "users",
  properties: {
    _id: p.type("ObjectId").primary(),
    id: p.string().serializedPrimaryKey(),
    email: p.string().unique(),
    active: p.boolean().default(true),
  },
});

export const MongoMembership = defineEntity({
  name: "Membership",
  collection: "memberships",
  properties: {
    _id: p.type("ObjectId").primary(),
    id: p.string().serializedPrimaryKey(),
    organizationId: p.string(),
    userId: p.string(),
    role: p.string(),
  },
  uniques: [{ name: "membership_identity", properties: ["organizationId", "userId"] }],
});
