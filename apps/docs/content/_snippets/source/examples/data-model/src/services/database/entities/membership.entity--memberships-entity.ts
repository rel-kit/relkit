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
