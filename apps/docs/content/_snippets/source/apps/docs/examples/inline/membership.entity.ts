/** An entity with an explicit relation and an indexed plain value. */
import { defineEntity } from "relkit/database";
import { User } from "./user.entity.js";

export const Membership = defineEntity("Membership", (t) => ({
  id: t.id(),
  organizationId: t.string().index(),
  role: t.enum(["member", "admin"]).default("member"),
  user: () => t.belongsTo(User, { onDelete: "cascade" }),
}));
