/** Organization memberships, unique per organization and user. */
import { defineEntity } from "relkit/database";

// #region memberships-entity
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
// #endregion memberships-entity
