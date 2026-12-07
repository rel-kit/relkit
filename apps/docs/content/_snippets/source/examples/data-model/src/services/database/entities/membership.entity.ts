/** Organization memberships, unique per organization and user. */
import { defineEntity } from "relkit/database";

export const Membership = defineEntity(
  "Membership",
  (t) => ({
    id: t.id(),
    organizationId: t.string(),
    userId: t.integer(),
    role: t.string(),
  }),
  { columns: "preserve", uniques: [["organizationId", "userId"]] },
);
