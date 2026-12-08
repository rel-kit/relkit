/**
 * The entities of the capability conformance (`capabilities-conformance.ts`).
 */
import { defineEntity } from "relkit/database";

/** An organization and its projects, which carry a tenant filter and a live filter. */
export const Organization = defineEntity("Organization", (t) => ({
  id: t.id(),
  name: t.string(),
  projects: () => t.hasMany(Project, "organization"),
}));
export const Project = defineEntity(
  "Project",
  (t) => ({
    id: t.id(),
    tenantId: t.string(),
    name: t.string(),
    archived: t.boolean().default(false),
    organization: () => t.belongsTo(Organization),
  }),
  {
    filters: {
      tenant: {
        where: (params: { tenantId: string }) => ({ tenantId: params.tenantId }),
        default: true,
      },
      live: { where: { archived: false }, default: true },
    },
  },
);
/** The entity the views read, and its rows. */
export const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  customerId: t.string(),
  amount: t.float(),
}));
export const orderRows = [
  { customerId: "a", amount: 40 },
  { customerId: "a", amount: 160 },
  { customerId: "b", amount: 10 },
];
/** An audited entity with a hook that refuses a blocked address. */
export const Account = defineEntity(
  "Account",
  (t) => ({ id: t.id(), email: t.string().unique(), plan: t.string() }),
  {
    audit: true,
    hooks: {
      beforeInsert: ({ data }) => {
        if (String(data.email).endsWith("@blocked.test")) throw new Error("blocked");
      },
    },
  },
);
